import {
  clearDevPreviewCourseMediaOverrides,
  listPublicCourses,
  setDevPreviewCourseMedia,
} from '../../services/courseService';
import {
  clearDevPreviewBundle,
  patchDevPreviewBundle,
  readDevPreviewBundle,
} from './devPreviewPersistence';
import {
  AUTHORIZED_PREVIEW_PARTNER_CODES,
  buildEbookProtectedChapters,
  createSeededEbooks,
  evaluateEbookCoupon,
  toAuthorizedPartnerEbookDto,
  toPublicEbookDto,
  validateEbookCoverImageUrl,
  validatePartnerDocxTemplateFileName,
  type AdminUpsertEbookPayload,
  type AuthorizedPartnerEbookDto,
  type EbookOrderItemDto,
  type EbookOrderRecord,
  type EbookPaymentMethod,
  type InternalEbookRecord,
  type PublicEbookDto,
  type UnlockedEbookAccessDto,
} from '../../data/ebooksCatalog';
import {
  cloneDefaultFounderProfile,
  sanitizeFounderProfileInput,
  type FounderProfileData,
} from '../../data/founderProfile';
import {
  createSeededPartnerAccounts,
  createSeededPartnerOrders,
  createSeededPartnerSupportTickets,
  evaluatePartnerCapabilities,
  PARTNER_ALLOWED_ACCENT_HEXES,
  sanitizePartnerText,
  validateSafeHttpsLogoUrl,
  type PartnerAccountRecord,
  type PartnerAccountStatus,
  type PartnerOrderItemType,
  type PartnerOrderRecord,
  type PartnerSupportCategory,
  type PartnerSupportTicketRecord,
} from '../../data/partnerPortalData';
import {
  containsSensitiveGovIdPattern,
  createDefaultHrDocumentChecklist,
  createSeededHrAttendance,
  createSeededHrLeaveRequests,
  createSeededHrPayrollRecords,
  createSeededHrPerformanceNotes,
  createSeededHrStaffProfiles,
  getCurrentIstMonthString,
  getTodayIstDateString,
  sanitizeHrText,
  validateSafeHrDocumentUrl,
  type HrAttendanceRecord,
  type HrAttendanceStatus,
  type HrDepartment,
  type HrDocumentCategory,
  type HrDocumentStatus,
  type HrEmploymentType,
  type HrLeaveRequestRecord,
  type HrLeaveStatus,
  type HrLeaveType,
  type HrPayrollPaymentMode,
  type HrPayrollRecord,
  type HrPayrollStatus,
  type HrPerformanceCategory,
  type HrPerformanceNoteRecord,
  type HrStaffDocumentItem,
  type HrStaffProfileRecord,
  type HrStaffStatus,
} from '../../data/hrManagementData';
import {
  buildUtmTrackingUrl,
  createSeededCouponRedemptions,
  createSeededMarketingCampaigns,
  createSeededMarketingCoupons,
  createSeededMarketingReferrals,
  createSeededReferralPayouts,
  PRESERVED_COUPON_CODES,
  sanitizeMarketingText,
  sanitizeUtmToken,
  validateLandingPagePath,
  type MarketingCampaignRecord,
  type MarketingCampaignStatus,
  type MarketingCouponRecord,
  type MarketingCouponRedemptionRecord,
  type MarketingDiscountType,
  type MarketingEligibilityScope,
  type MarketingOfferKind,
  type MarketingPayoutPaymentMode,
  type MarketingReferralPayoutRecord,
  type MarketingReferralPayoutStatus,
  type MarketingReferralRecord,
  type MarketingReferralStatus,
  type MarketingReferrerType,
} from '../../data/marketingGrowthData';
import {
  DEFAULT_AI_GUARDRAIL_CONFIG,
  type AiGuardrailConfig,
  type AiUsageSnapshot,
} from '../../services/aiGuidanceEngine';
import {
  assertAiAutomationActionAllowed,
  buildEnquiryReportSummary,
  buildFollowUpReminders,
  buildLeadClassificationSuggestions,
  buildSupportCategorizationSuggestions,
  DEFAULT_AI_PROVIDER_CONFIG,
  estimateLocalTokens,
  generateGroundedAiContentDraft,
  PROHIBITED_AUTONOMOUS_ACTIONS,
  type AiContentApprovalStatus,
  type AiContentDraftCategory,
  type AiContentDraftRecord,
  type AiEnquiryReportSummary,
  type AiFollowUpReminderItem,
  type AiLeadClassificationSuggestion,
  type AiSupportCategorizationSuggestion,
  type AiUsageFeatureKey,
  type AiUsageLogEntry,
  type GenerateAiContentDraftInput,
} from '../../services/aiGovernanceEngine';
import {
  createSeededSeoRedirects,
  DEFAULT_SEO_INDEXING_CONFIG,
  normalizeSeoPath,
  type SeoIndexingConfig,
  type SeoRedirectRule,
} from '../../services/seoManager';
import {
  parseYouTubePreviewUrl,
  validateCourseBannerImageUrl,
} from '../../utils/courseMedia';
import {
  validateAttachmentRefClient,
  validateVideoEmbedUrlClient,
  validateViewOnlyMaterialUrlClient,
} from '../../utils/lmsUrlGuard';
import { evaluateCourseModuleProgressionClient } from '../../utils/moduleProgression';
import { DEV_PREVIEW_ADMIN_USER } from '../devPreview';
import {
  DEFAULT_RECONCILED_REGISTER_FIELDS,
  deriveDefaultLeadTemperature,
  PAYMENT_MODES,
} from '../types';
import { devPreviewExamsStore } from './devPreviewExamsStore';
import {
  DEFAULT_ADMIN_PASSWORD_POLICY,
  assertRequiredPermission,
  resolveEffectivePaymentLinkStatus,
  sanitizeAttachmentUrl,
  type AdminLoginHistoryEntry,
  type AdminPasswordPolicyConfig,
  type CourseTransferRecord,
  type FacultyAttendanceRecord,
  type FacultyAttendanceStatus,
  type FeePaymentLinkRecord,
  type StudentSupportCategory,
  type StudentSupportNoteRecord,
  type StudentSupportStatus,
} from './section4Governance';
import type {
  AcademicBatchDetailDto,
  AcademicBatchSummaryDto,
  AcademicNoticeDto,
  AcademicsOverviewKpisDto,
  AcademicsPaginatedResult,
  AcademicTimetableSlotDto,
  AdminCmsPageSummary,
  AdminCmsPageVersionSummary,
  AdminCourseCategorySummary,
  AdminCourseDetail,
  AdminCourseListItem,
  AdminCourseVersionDetail,
  AdminCourseVersionSummary,
  AdminLmsCourseCurriculumDto,
  AdminMediaAssetSummary,
  AdminOverviewResponse,
  AdminPriceHistoryEntry,
  AdminUserStatus,
  AdmissionDto,
  AssignBatchStudentPayload,
  AttendanceStatus,
  AuditFilterMetaResponse,
  BankDepositDto,
  BatchAttendanceEntryDto,
  BatchAttendanceSheetDto,
  BatchStudentAssignmentStatus,
  BatchStudentRosterItemDto,
  CmsPageContent,
  ConvertLeadToAdmissionPayload,
  CourseCommercialDoc,
  CourseContentCompleteness,
  CourseEnrollmentDto,
  CourseMediaRole,
  CourseModuleDoc,
  CourseOverviewMetrics,
  CoursePricingType,
  CourseStatus,
  CourseStructuredContent,
  CreateAcademicBatchPayload,
  CrmLeadSource,
  CreateAcademicNoticePayload,
  CreateBankDepositPayload,
  CreateCrmLeadPayload,
  CreateFeePlanPayload,
  CreateLmsAssignmentPayload,
  CreateLmsLessonPayload,
  CreateLmsModulePayload,
  CreateLmsStudyMaterialPayload,
  CreateOfficeExpensePayload,
  CrmCounselorDto,
  CrmDashboardKpisDto,
  CrmDuplicateMatchDto,
  CrmDuplicateMatchReason,
  CrmFollowUpChannel,
  CrmFollowUpDto,
  CrmLeadDetailDto,
  CrmLeadDto,
  CrmLeadStatus,
  CrmLeadTemperature,
  CrmStatusHistoryDto,
  EnrollExistingStudentPayload,
  FeeInstallmentDto,
  FeePaymentReceiptDto,
  FeePaymentSubmissionDto,
  FeeRefundDto,
  FinanceSummaryKpisDto,
  GradeLmsSubmissionPayload,
  IssueFeeRefundPayload,
  ListAcademicBatchesParams,
  ListAcademicNoticesParams,
  ListAdminCoursesParams,
  ListAdminLmsCoursesParams,
  ListAdminSessionsParams,
  ListAdminUsersParams,
  ListAdmissionsParams,
  ListAuditLogsParams,
  ListBankDepositsParams,
  ListCrmLeadsParams,
  ListFeePaymentSubmissionsParams,
  ListFeePlansParams,
  ListFeeReceiptsParams,
  ListFeeRefundsParams,
  ListLmsSubmissionsParams,
  ListOfficeExpensesParams,
  ListStudentsParams,
  PublicFeePaymentSubmitPayload,
  PublicFeePaymentSubmitResponse,
  PublicPlacementRequestPayload,
  PublicPlacementRequestResponse,
  ReconciledModuleExamRecord,
  VerifyFeePaymentSubmissionPayload,
  LmsAssignmentDto,
  LmsAssignmentSubmissionDto,
  LmsCourseOverviewItemDto,
  LmsDrmContentTokenDto,
  LmsDrmDeviceDto,
  LmsDrmDeviceRegistrationResultDto,
  LmsDrmDeviceSummaryDto,
  LmsDrmOfflineVaultSyncResultDto,
  LmsDrmResetResultDto,
  LmsLessonDto,
  LmsLessonProgressStatus,
  LmsLicenseTier,
  LmsModuleDto,
  LmsPaginatedResult,
  LmsStudyMaterialDto,
  MarkBatchAttendancePayload,
  MediaAccessClassification,
  MediaStorageStatus,
  OfficeExpenseDto,
  PaginatedResponse,
  PaymentMode,
  RecordFeePaymentPayload,
  ReviewOfficeExpensePayload,
  SafeAdminPermissionSummary,
  SafeAdminRoleSummary,
  SafeAdminSessionSummary,
  SafeAdminUserDetail,
  SafeAdminUserSummary,
  SafeAuditLogSummary,
  Student360Dto,
  StudentAccountSummaryDto,
  StudentCoursePlayerAssignmentDto,
  StudentCoursePlayerDto,
  StudentCoursePlayerLessonDto,
  StudentCoursePlayerModuleDto,
  StudentDashboardCourseCardDto,
  StudentDashboardNotificationDto,
  StudentDashboardSummaryDto,
  StudentEnrollmentSummaryDto,
  StudentFeePlanDto,
  StudentLearningHistoryEntryDto,
  StudentLessonProgressResultDto,
  StudentProfileDto,
  StudentResumeLearningDto,
  StudentSummaryDto,
  SubmitStudentAssignmentPayload,
  TimetableDayOfWeek,
  UpdateAcademicBatchPayload,
  UpdateAcademicNoticePayload,
  UpdateAdmissionPayload,
  UpdateBankDepositPayload,
  UpdateCrmLeadPayload,
  UpdateFeePlanPayload,
  UpdateLmsAssignmentPayload,
  UpdateLmsLessonPayload,
  UpdateLmsModulePayload,
  UpdateLmsStudyMaterialPayload,
  UpdateOfficeExpensePayload,
  UpdateStudentLessonProgressPayload,
  UpdateStudentProfilePayload,
  VoidAndReissueReceiptPayload,
} from '../types';

/**
 * STATEFUL DEVELOPMENT PREVIEW STORE
 *
 * Used strictly when `isAdminDevPreviewEnabled()` is true (non-production local / AI Studio
 * preview without live PostgreSQL/Firebase credentials). Allows complete interactive testing
 * of Master Admin Overview, CRM Leads, Follow-Ups, Counselor Workspace, Lead → Admission
 * conversion, Admissions Register, Courses, and CMS without any fake production bypass.
 */

const COUNSELORS: CrmCounselorDto[] = [
  {
    id: DEV_PREVIEW_ADMIN_USER.id,
    email: DEV_PREVIEW_ADMIN_USER.email,
    displayName: 'Ashish Verma (Director)',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'priya.singh@empowereducare.dev',
    displayName: 'Priya Singh (Lead Counselor)',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    email: 'rohit.mishra@empowereducare.dev',
    displayName: 'Rohit Mishra (Admissions Desk)',
  },
];

function hoursFromNow(deltaHours: number): string {
  return new Date(Date.now() + deltaHours * 3600 * 1000).toISOString();
}

function makeUuid(seq: number): string {
  return `10000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
}

function buildPreviewAdminUid(email: string): string {
  const normalized = email.trim().toLowerCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `usr-${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

type InternalAdminUser = Mutable<SafeAdminUserSummary> & {
  firebaseUid: string;
  roles: string[];
};

type InternalLead = Mutable<CrmLeadDto> & {
  followUps: CrmFollowUpDto[];
  statusHistory: CrmStatusHistoryDto[];
};

interface InternalAcademicBatch {
  id: string;
  batchCode: string;
  batchName: string;
  courseId: string | null;
  courseTitle: string | null;
  mode: AcademicBatchSummaryDto['mode'];
  classroomLabel: string | null;
  facultyName: string;
  maxCapacity: number;
  enrolledCount: number;
  startDate: string;
  endDate: string | null;
  scheduleSummary: string | null;
  status: AcademicBatchSummaryDto['status'];
  timetableSlots: AcademicTimetableSlotDto[];
  createdAt: string;
  updatedAt: string;
}

interface InternalBatchAssignment {
  assignmentId: string;
  batchId: string;
  studentId: string;
  enrollmentId: string;
  assignedDate: string;
  status: BatchStudentAssignmentStatus;
  transferNote: string | null;
}

interface InternalAttendanceRecord {
  batchId: string;
  studentId: string;
  attendanceDate: string;
  status: AttendanceStatus;
  remarks: string | null;
  markedBy: string | null;
  markedByLabel: string | null;
  markedAt: string;
}

const TIMETABLE_DAY_SORT: Record<TimetableDayOfWeek, number> = {
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
  SUN: 7,
};

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function offsetIsoDate(deltaDays: number): string {
  return new Date(Date.now() + deltaDays * 86400 * 1000).toISOString().slice(0, 10);
}

function calcPercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

interface InternalLmsProgressRecord {
  id: string;
  studentId: string;
  enrollmentId: string;
  courseId: string;
  lessonId: string;
  status: LmsLessonProgressStatus;
  watchSeconds: number;
  completedAt: string | null;
  updatedAt: string;
}

function stripCmsHtml(value: string): string {
  return value
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim();
}

function sanitizeOptionalCmsText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = stripCmsHtml(value);
  return cleaned || null;
}

function sanitizeCmsContent(content: CmsPageContent): CmsPageContent {
  return {
    heroEyebrow: sanitizeOptionalCmsText(content.heroEyebrow),
    heroTitle: stripCmsHtml(content.heroTitle || 'Empower Educare'),
    heroSubtitle: sanitizeOptionalCmsText(content.heroSubtitle),
    primaryCtaLabel: sanitizeOptionalCmsText(content.primaryCtaLabel),
    primaryCtaPath: sanitizeOptionalCmsText(content.primaryCtaPath),
    secondaryCtaLabel: sanitizeOptionalCmsText(content.secondaryCtaLabel),
    secondaryCtaPath: sanitizeOptionalCmsText(content.secondaryCtaPath),
    bannerNotice: sanitizeOptionalCmsText(content.bannerNotice),
    seoTitle: sanitizeOptionalCmsText(content.seoTitle),
    seoDescription: sanitizeOptionalCmsText(content.seoDescription),
    sections: (content.sections ?? []).map((sec) => ({
      sectionKey: stripCmsHtml(sec.sectionKey),
      heading: stripCmsHtml(sec.heading),
      subheading: sanitizeOptionalCmsText(sec.subheading),
      body: stripCmsHtml(sec.body),
      ctaLabel: sanitizeOptionalCmsText(sec.ctaLabel),
      ctaPath: sanitizeOptionalCmsText(sec.ctaPath),
      visible: sec.visible !== false,
      items: (sec.items ?? []).map((item) => ({
        title: stripCmsHtml(item.title),
        detail: stripCmsHtml(item.detail),
        badge: sanitizeOptionalCmsText(item.badge),
      })),
    })),
  };
}

interface PersistedAdminStoreSnapshot {
  adminUsers?: InternalAdminUser[];
  adminRoles?: (Mutable<SafeAdminRoleSummary> & { permissions: string[] })[];
  adminSessions?: Mutable<SafeAdminSessionSummary>[];
  adminAuditLogs?: SafeAuditLogSummary[];
  leads?: InternalLead[];
  admissions?: AdmissionDto[];
  studentProfiles?: Record<string, StudentProfileDto>;
  studentMeta?: Record<
    string,
    { dateOfBirth: string | null; qualification: string | null; cityOrArea: string | null }
  >;
  feePlans?: StudentFeePlanDto[];
  receipts?: FeePaymentReceiptDto[];
  refunds?: FeeRefundDto[];
  expenses?: OfficeExpenseDto[];
  bankDeposits?: BankDepositDto[];
  paymentSubmissions?: Mutable<FeePaymentSubmissionDto>[];
  batches?: InternalAcademicBatch[];
  batchAssignments?: InternalBatchAssignment[];
  attendanceRecords?: Record<string, InternalAttendanceRecord>;
  notices?: AcademicNoticeDto[];
  lmsModules?: Mutable<LmsModuleDto>[];
  lmsMaterials?: Mutable<LmsStudyMaterialDto>[];
  lmsAssignments?: Mutable<LmsAssignmentDto>[];
  lmsSubmissions?: Mutable<LmsAssignmentSubmissionDto>[];
  lmsProgress?: Record<string, InternalLmsProgressRecord>;
  lmsDrmDevices?: {
    id: string;
    studentId: string;
    deviceFingerprint: string;
    deviceLabel: string;
    userAgentSummary: string | null;
    registeredAt: string;
    lastSeenAt: string;
    isActive: boolean;
  }[];
  courseCategories?: Mutable<AdminCourseCategorySummary>[];
  courseDetailsMap?: Record<string, AdminCourseDetail>;
  courseVersionsMap?: Record<string, AdminCourseVersionDetail[]>;
  priceHistoryMap?: Record<string, AdminPriceHistoryEntry[]>;
  mediaAssets?: AdminMediaAssetSummary[];
  cmsPagesMap?: Record<string, AdminCmsPageSummary>;
  cmsPageVersionsMap?: Record<string, AdminCmsPageVersionSummary[]>;
  ebookCatalog?: InternalEbookRecord[];
  ebookOrders?: EbookOrderRecord[];
  founderProfile?: FounderProfileData;
  partnerAccounts?: PartnerAccountRecord[];
  partnerOrders?: PartnerOrderRecord[];
  partnerSupportTickets?: PartnerSupportTicketRecord[];
  hrStaffProfiles?: HrStaffProfileRecord[];
  hrAttendanceRecords?: HrAttendanceRecord[];
  hrLeaveRequests?: HrLeaveRequestRecord[];
  hrPayrollRecords?: HrPayrollRecord[];
  hrPerformanceNotes?: HrPerformanceNoteRecord[];
  marketingCampaigns?: MarketingCampaignRecord[];
  marketingCoupons?: MarketingCouponRecord[];
  marketingCouponRedemptions?: MarketingCouponRedemptionRecord[];
  marketingReferrals?: MarketingReferralRecord[];
  marketingReferralPayouts?: MarketingReferralPayoutRecord[];
  aiGuardrailConfig?: AiGuardrailConfig;
  aiUsage?: {
    publicSessionTurnsUsed: number;
    studentDailyPromptsUsed: number;
    adminDailyDraftsUsed?: number;
    lastUsageDateIst: string;
    careerCounselorSessionsCount: number;
    studentStudyAssistsCount: number;
    assessmentAssistsCount?: number;
    contentDraftsGeneratedCount?: number;
    automationRunsCount?: number;
    careerLeadsCapturedCount: number;
    totalEstimatedTokens?: number;
    tokensByFeature?: Partial<Record<AiUsageFeatureKey, number>>;
    callsByFeature?: Partial<Record<AiUsageFeatureKey, number>>;
    recentLogs?: AiUsageLogEntry[];
  };
  aiContentDrafts?: AiContentDraftRecord[];
  aiAutomationDismissedIds?: string[];
  aiDraftSeq?: number;
  seoIndexingConfig?: SeoIndexingConfig;
  seoRedirects?: SeoRedirectRule[];
  passwordPolicy?: AdminPasswordPolicyConfig;
  loginHistory?: AdminLoginHistoryEntry[];
  paymentLinks?: FeePaymentLinkRecord[];
  courseTransfers?: CourseTransferRecord[];
  studentSupportNotes?: StudentSupportNoteRecord[];
  facultyAttendanceRecords?: FacultyAttendanceRecord[];
  studentSecurityMeta?: Record<string, { lastPasswordChangedAt: string | null }>;
  counters?: {
    leadSeq?: number;
    admSeq?: number;
    stuSeq?: number;
    rcpSeq?: number;
    rfdSeq?: number;
    expSeq?: number;
    depSeq?: number;
    paySubSeq?: number;
    batchSeq?: number;
    noticeSeq?: number;
    materialSeq?: number;
    assignmentSeq?: number;
    categorySeq?: number;
    mediaSeq?: number;
    ebookOrderSeq?: number;
    partnerOrderSeq?: number;
    partnerTicketSeq?: number;
    partnerAppSeq?: number;
    hrStaffSeq?: number;
    hrLeaveSeq?: number;
    hrPayrollSeq?: number;
    mktCampaignSeq?: number;
    mktReferralSeq?: number;
    mktPayoutSeq?: number;
    paymentLinkSeq?: number;
    supportNoteSeq?: number;
    idCounter?: number;
  };
}

class DevPreviewStore {
  private adminUsers: InternalAdminUser[] = [];
  private adminRoles: (Mutable<SafeAdminRoleSummary> & { permissions: string[] })[] = [];
  private adminSessions: Mutable<SafeAdminSessionSummary>[] = [];
  private adminAuditLogs: SafeAuditLogSummary[] = [];
  private leads: InternalLead[] = [];
  private admissions: AdmissionDto[] = [];
  private studentProfiles = new Map<string, StudentProfileDto>();
  private studentMeta = new Map<
    string,
    { dateOfBirth: string | null; qualification: string | null; cityOrArea: string | null }
  >();
  private feePlans: StudentFeePlanDto[] = [];
  private receipts: FeePaymentReceiptDto[] = [];
  private refunds: FeeRefundDto[] = [];
  private expenses: OfficeExpenseDto[] = [];
  private bankDeposits: BankDepositDto[] = [];
  private paymentSubmissions: Mutable<FeePaymentSubmissionDto>[] = [];
  private batches: InternalAcademicBatch[] = [];
  private batchAssignments: InternalBatchAssignment[] = [];
  private attendanceRecords = new Map<string, InternalAttendanceRecord>();
  private notices: AcademicNoticeDto[] = [];
  private lmsModules: Mutable<LmsModuleDto>[] = [];
  private lmsMaterials: Mutable<LmsStudyMaterialDto>[] = [];
  private lmsAssignments: Mutable<LmsAssignmentDto>[] = [];
  private lmsSubmissions: Mutable<LmsAssignmentSubmissionDto>[] = [];
  private lmsProgress = new Map<string, InternalLmsProgressRecord>();
  private lmsDrmDevices: {
    id: string;
    studentId: string;
    deviceFingerprint: string;
    deviceLabel: string;
    userAgentSummary: string | null;
    registeredAt: string;
    lastSeenAt: string;
    isActive: boolean;
  }[] = [];
  private courseCategories: Mutable<AdminCourseCategorySummary>[] = [];
  private courseDetailsMap = new Map<string, AdminCourseDetail>();
  private courseVersionsMap = new Map<string, AdminCourseVersionDetail[]>();
  private priceHistoryMap = new Map<string, AdminPriceHistoryEntry[]>();
  private mediaAssets: AdminMediaAssetSummary[] = [];
  private cmsPagesMap = new Map<string, AdminCmsPageSummary>();
  private cmsPageVersionsMap = new Map<string, AdminCmsPageVersionSummary[]>();
  private ebookCatalog: InternalEbookRecord[] = [];
  private ebookOrders: EbookOrderRecord[] = [];
  private founderProfile: FounderProfileData = cloneDefaultFounderProfile();
  private partnerAccounts: PartnerAccountRecord[] = [];
  private partnerOrders: PartnerOrderRecord[] = [];
  private partnerSupportTickets: PartnerSupportTicketRecord[] = [];
  private hrStaffProfiles: HrStaffProfileRecord[] = [];
  private hrAttendanceRecords: HrAttendanceRecord[] = [];
  private hrLeaveRequests: HrLeaveRequestRecord[] = [];
  private hrPayrollRecords: HrPayrollRecord[] = [];
  private hrPerformanceNotes: HrPerformanceNoteRecord[] = [];
  private marketingCampaigns: MarketingCampaignRecord[] = [];
  private marketingCoupons: MarketingCouponRecord[] = [];
  private marketingCouponRedemptions: MarketingCouponRedemptionRecord[] = [];
  private marketingReferrals: MarketingReferralRecord[] = [];
  private marketingReferralPayouts: MarketingReferralPayoutRecord[] = [];
  private aiGuardrailConfig: AiGuardrailConfig = {
    ...DEFAULT_AI_GUARDRAIL_CONFIG,
  };
  private aiUsage: {
    publicSessionTurnsUsed: number;
    studentDailyPromptsUsed: number;
    adminDailyDraftsUsed: number;
    lastUsageDateIst: string;
    careerCounselorSessionsCount: number;
    studentStudyAssistsCount: number;
    assessmentAssistsCount: number;
    contentDraftsGeneratedCount: number;
    automationRunsCount: number;
    careerLeadsCapturedCount: number;
    totalEstimatedTokens: number;
    tokensByFeature: Record<AiUsageFeatureKey, number>;
    callsByFeature: Record<AiUsageFeatureKey, number>;
    recentLogs: AiUsageLogEntry[];
  } = {
    publicSessionTurnsUsed: 0,
    studentDailyPromptsUsed: 0,
    adminDailyDraftsUsed: 0,
    lastUsageDateIst: getTodayIstDateString(),
    careerCounselorSessionsCount: 0,
    studentStudyAssistsCount: 0,
    assessmentAssistsCount: 0,
    contentDraftsGeneratedCount: 0,
    automationRunsCount: 0,
    careerLeadsCapturedCount: 0,
    totalEstimatedTokens: 0,
    tokensByFeature: {
      PUBLIC_CAREER: 0,
      STUDENT_LMS: 0,
      ASSESSMENT_ASSIST: 0,
      CONTENT_DRAFT: 0,
      AUTOMATION_ASSIST: 0,
    },
    callsByFeature: {
      PUBLIC_CAREER: 0,
      STUDENT_LMS: 0,
      ASSESSMENT_ASSIST: 0,
      CONTENT_DRAFT: 0,
      AUTOMATION_ASSIST: 0,
    },
    recentLogs: [],
  };
  private aiContentDrafts: AiContentDraftRecord[] = [];
  private aiAutomationDismissedIds: string[] = [];
  private aiDraftSeq = 2;
  private seoIndexingConfig: SeoIndexingConfig = {
    ...DEFAULT_SEO_INDEXING_CONFIG,
    customNoindexPaths: [...DEFAULT_SEO_INDEXING_CONFIG.customNoindexPaths],
  };
  private seoRedirects: SeoRedirectRule[] = [];
  private passwordPolicy: AdminPasswordPolicyConfig = {
    ...DEFAULT_ADMIN_PASSWORD_POLICY,
    mandatoryMfaRoles: [...DEFAULT_ADMIN_PASSWORD_POLICY.mandatoryMfaRoles],
  };
  private loginHistory: AdminLoginHistoryEntry[] = [];
  private paymentLinks: FeePaymentLinkRecord[] = [];
  private courseTransfers: CourseTransferRecord[] = [];
  private studentSupportNotes: StudentSupportNoteRecord[] = [];
  private facultyAttendanceRecords: FacultyAttendanceRecord[] = [];
  private studentSecurityMeta = new Map<
    string,
    { lastPasswordChangedAt: string | null }
  >();
  private leadSeq = 1045;
  private admSeq = 110;
  private stuSeq = 204;
  private rcpSeq = 2;
  private rfdSeq = 0;
  private expSeq = 3;
  private depSeq = 1;
  private paySubSeq = 2;
  private batchSeq = 3;
  private noticeSeq = 3;
  private materialSeq = 4;
  private assignmentSeq = 3;
  private categorySeq = 4;
  private mediaSeq = 2;
  private ebookOrderSeq = 100;
  private partnerOrderSeq = 102;
  private partnerTicketSeq = 202;
  private partnerAppSeq = 5;
  private hrStaffSeq = 5;
  private hrLeaveSeq = 2;
  private hrPayrollSeq = 3;
  private mktCampaignSeq = 4;
  private mktReferralSeq = 103;
  private mktPayoutSeq = 2;
  private paymentLinkSeq = 102;
  private supportNoteSeq = 302;
  private idCounter = 900;
  private previewSessionStartedAt = '';

  constructor() {
    this.seed();
    this.hydrateFromPersistence();
    this.registerExamsProgressionBridge();
  }

  private registerExamsProgressionBridge(): void {
    devPreviewExamsStore.registerLmsProgressionBridge({
      getCourseLmsInputs: (courseId: string, studentId: string) =>
        this.getLmsProgressionInputs(courseId, studentId),
      onModuleExamScored: (input) => this.syncStudentModuleExamScore(input),
    });
  }

  private persistState(): void {
    try {
      const snapshot: PersistedAdminStoreSnapshot = {
        adminUsers: this.adminUsers,
        adminRoles: this.adminRoles,
        adminSessions: this.adminSessions,
        adminAuditLogs: this.adminAuditLogs,
        leads: this.leads,
        admissions: this.admissions,
        studentProfiles: Object.fromEntries(this.studentProfiles.entries()),
        studentMeta: Object.fromEntries(this.studentMeta.entries()),
        feePlans: this.feePlans,
        receipts: this.receipts,
        refunds: this.refunds,
        expenses: this.expenses,
        bankDeposits: this.bankDeposits,
        paymentSubmissions: this.paymentSubmissions,
        batches: this.batches,
        batchAssignments: this.batchAssignments,
        attendanceRecords: Object.fromEntries(this.attendanceRecords.entries()),
        notices: this.notices,
        lmsModules: this.lmsModules,
        lmsMaterials: this.lmsMaterials,
        lmsAssignments: this.lmsAssignments,
        lmsSubmissions: this.lmsSubmissions,
        lmsProgress: Object.fromEntries(this.lmsProgress.entries()),
        lmsDrmDevices: this.lmsDrmDevices,
        courseCategories: this.courseCategories,
        courseDetailsMap: Object.fromEntries(this.courseDetailsMap.entries()),
        courseVersionsMap: Object.fromEntries(this.courseVersionsMap.entries()),
        priceHistoryMap: Object.fromEntries(this.priceHistoryMap.entries()),
        mediaAssets: this.mediaAssets,
        cmsPagesMap: Object.fromEntries(this.cmsPagesMap.entries()),
        cmsPageVersionsMap: Object.fromEntries(this.cmsPageVersionsMap.entries()),
        ebookCatalog: this.ebookCatalog,
        ebookOrders: this.ebookOrders,
        founderProfile: this.founderProfile,
        partnerAccounts: this.partnerAccounts,
        partnerOrders: this.partnerOrders,
        partnerSupportTickets: this.partnerSupportTickets,
        hrStaffProfiles: this.hrStaffProfiles,
        hrAttendanceRecords: this.hrAttendanceRecords,
        hrLeaveRequests: this.hrLeaveRequests,
        hrPayrollRecords: this.hrPayrollRecords,
        hrPerformanceNotes: this.hrPerformanceNotes,
        marketingCampaigns: this.marketingCampaigns,
        marketingCoupons: this.marketingCoupons,
        marketingCouponRedemptions: this.marketingCouponRedemptions,
        marketingReferrals: this.marketingReferrals,
        marketingReferralPayouts: this.marketingReferralPayouts,
        aiGuardrailConfig: this.aiGuardrailConfig,
        aiUsage: this.aiUsage,
        aiContentDrafts: this.aiContentDrafts,
        aiAutomationDismissedIds: this.aiAutomationDismissedIds,
        aiDraftSeq: this.aiDraftSeq,
        seoIndexingConfig: this.seoIndexingConfig,
        seoRedirects: this.seoRedirects,
        passwordPolicy: this.passwordPolicy,
        loginHistory: this.loginHistory,
        paymentLinks: this.paymentLinks,
        courseTransfers: this.courseTransfers,
        studentSupportNotes: this.studentSupportNotes,
        facultyAttendanceRecords: this.facultyAttendanceRecords,
        studentSecurityMeta: Object.fromEntries(
          this.studentSecurityMeta.entries()
        ),
        counters: {
          leadSeq: this.leadSeq,
          admSeq: this.admSeq,
          stuSeq: this.stuSeq,
          rcpSeq: this.rcpSeq,
          rfdSeq: this.rfdSeq,
          expSeq: this.expSeq,
          depSeq: this.depSeq,
          paySubSeq: this.paySubSeq,
          batchSeq: this.batchSeq,
          noticeSeq: this.noticeSeq,
          materialSeq: this.materialSeq,
          assignmentSeq: this.assignmentSeq,
          categorySeq: this.categorySeq,
          mediaSeq: this.mediaSeq,
          ebookOrderSeq: this.ebookOrderSeq,
          partnerOrderSeq: this.partnerOrderSeq,
          partnerTicketSeq: this.partnerTicketSeq,
          partnerAppSeq: this.partnerAppSeq,
          hrStaffSeq: this.hrStaffSeq,
          hrLeaveSeq: this.hrLeaveSeq,
          hrPayrollSeq: this.hrPayrollSeq,
          mktCampaignSeq: this.mktCampaignSeq,
          mktReferralSeq: this.mktReferralSeq,
          mktPayoutSeq: this.mktPayoutSeq,
          paymentLinkSeq: this.paymentLinkSeq,
          supportNoteSeq: this.supportNoteSeq,
          idCounter: this.idCounter,
        },
      };
      patchDevPreviewBundle('adminStore', snapshot);
    } catch {
      // Ignore serialization issues
    }
  }

  private hydrateFromPersistence(): void {
    const bundle = readDevPreviewBundle();
    const persisted = bundle?.adminStore as PersistedAdminStoreSnapshot | undefined;
    if (!persisted || typeof persisted !== 'object') return;

    if (Array.isArray(persisted.adminUsers)) this.adminUsers = persisted.adminUsers;
    if (Array.isArray(persisted.adminRoles)) {
      const seededDefaults = [...this.adminRoles];
      const mergedRoles = persisted.adminRoles.map((r) => ({
        ...r,
        permissions: Array.isArray(r.permissions) ? [...r.permissions] : [],
      }));
      for (const defaultRole of seededDefaults) {
        if (!mergedRoles.some((r) => r.roleKey === defaultRole.roleKey)) {
          mergedRoles.push(defaultRole);
        }
      }
      this.adminRoles = mergedRoles;
    }
    if (Array.isArray(persisted.adminSessions)) this.adminSessions = persisted.adminSessions;
    if (Array.isArray(persisted.adminAuditLogs)) this.adminAuditLogs = persisted.adminAuditLogs;
    if (Array.isArray(persisted.leads)) this.leads = persisted.leads;
    if (Array.isArray(persisted.admissions)) {
      this.admissions = persisted.admissions.map((adm) => ({
        ...DEFAULT_RECONCILED_REGISTER_FIELDS,
        ...adm,
      }));
    }
    if (persisted.studentProfiles) {
      this.studentProfiles = new Map(
        Object.entries(persisted.studentProfiles).map(([id, prof]) => [
          id,
          { ...DEFAULT_RECONCILED_REGISTER_FIELDS, ...prof },
        ])
      );
    }
    if (persisted.studentMeta) {
      this.studentMeta = new Map(Object.entries(persisted.studentMeta));
    }
    if (Array.isArray(persisted.feePlans)) this.feePlans = persisted.feePlans;
    if (Array.isArray(persisted.receipts)) this.receipts = persisted.receipts;
    if (Array.isArray(persisted.refunds)) this.refunds = persisted.refunds;
    if (Array.isArray(persisted.expenses)) this.expenses = persisted.expenses;
    if (Array.isArray(persisted.bankDeposits)) this.bankDeposits = persisted.bankDeposits;
    if (Array.isArray(persisted.paymentSubmissions)) {
      this.paymentSubmissions = persisted.paymentSubmissions;
    }
    if (Array.isArray(persisted.batches)) this.batches = persisted.batches;
    if (Array.isArray(persisted.batchAssignments)) this.batchAssignments = persisted.batchAssignments;
    if (persisted.attendanceRecords) {
      this.attendanceRecords = new Map(Object.entries(persisted.attendanceRecords));
    }
    if (Array.isArray(persisted.notices)) this.notices = persisted.notices;
    if (Array.isArray(persisted.lmsModules)) this.lmsModules = persisted.lmsModules;
    if (Array.isArray(persisted.lmsMaterials)) this.lmsMaterials = persisted.lmsMaterials;
    if (Array.isArray(persisted.lmsAssignments)) this.lmsAssignments = persisted.lmsAssignments;
    if (Array.isArray(persisted.lmsSubmissions)) this.lmsSubmissions = persisted.lmsSubmissions;
    if (persisted.lmsProgress) {
      this.lmsProgress = new Map(Object.entries(persisted.lmsProgress));
    }
    if (Array.isArray(persisted.lmsDrmDevices)) this.lmsDrmDevices = persisted.lmsDrmDevices;
    if (Array.isArray(persisted.courseCategories)) {
      this.courseCategories = persisted.courseCategories;
    }
    if (persisted.courseDetailsMap) {
      this.courseDetailsMap = new Map(Object.entries(persisted.courseDetailsMap));
    }
    if (persisted.courseVersionsMap) {
      this.courseVersionsMap = new Map(Object.entries(persisted.courseVersionsMap));
    }
    if (persisted.priceHistoryMap) {
      this.priceHistoryMap = new Map(Object.entries(persisted.priceHistoryMap));
    }
    if (Array.isArray(persisted.mediaAssets)) this.mediaAssets = persisted.mediaAssets;
    if (persisted.cmsPagesMap) {
      for (const [key, value] of Object.entries(persisted.cmsPagesMap)) {
        this.cmsPagesMap.set(key, value);
      }
    }
    if (persisted.cmsPageVersionsMap) {
      for (const [key, value] of Object.entries(persisted.cmsPageVersionsMap)) {
        this.cmsPageVersionsMap.set(key, value);
      }
    }
    if (Array.isArray(persisted.ebookCatalog) && persisted.ebookCatalog.length > 0) {
      this.ebookCatalog = persisted.ebookCatalog.map((b) => ({
        ...b,
        isActive: b.isActive ?? true,
        isFeatured: b.isFeatured ?? false,
      }));
    }
    if (Array.isArray(persisted.ebookOrders)) {
      this.ebookOrders = persisted.ebookOrders;
    }
    if (persisted.founderProfile && typeof persisted.founderProfile === 'object') {
      try {
        this.founderProfile = sanitizeFounderProfileInput(
          persisted.founderProfile,
          cloneDefaultFounderProfile()
        );
      } catch {
        this.founderProfile = cloneDefaultFounderProfile();
      }
    }
    if (Array.isArray(persisted.partnerAccounts) && persisted.partnerAccounts.length > 0) {
      this.partnerAccounts = persisted.partnerAccounts;
    }
    if (Array.isArray(persisted.partnerOrders)) {
      this.partnerOrders = persisted.partnerOrders;
    }
    if (Array.isArray(persisted.partnerSupportTickets)) {
      this.partnerSupportTickets = persisted.partnerSupportTickets;
    }
    if (Array.isArray(persisted.hrStaffProfiles) && persisted.hrStaffProfiles.length > 0) {
      this.hrStaffProfiles = persisted.hrStaffProfiles;
    }
    if (Array.isArray(persisted.hrAttendanceRecords)) {
      this.hrAttendanceRecords = persisted.hrAttendanceRecords;
    }
    if (Array.isArray(persisted.hrLeaveRequests)) {
      this.hrLeaveRequests = persisted.hrLeaveRequests;
    }
    if (Array.isArray(persisted.hrPayrollRecords)) {
      this.hrPayrollRecords = persisted.hrPayrollRecords;
    }
    if (Array.isArray(persisted.hrPerformanceNotes)) {
      this.hrPerformanceNotes = persisted.hrPerformanceNotes;
    }
    if (Array.isArray(persisted.marketingCampaigns) && persisted.marketingCampaigns.length > 0) {
      this.marketingCampaigns = persisted.marketingCampaigns;
    }
    if (Array.isArray(persisted.marketingCoupons) && persisted.marketingCoupons.length > 0) {
      this.marketingCoupons = persisted.marketingCoupons;
      this.ensurePreservedCouponsPresent();
    }
    if (Array.isArray(persisted.marketingCouponRedemptions)) {
      this.marketingCouponRedemptions = persisted.marketingCouponRedemptions;
    }
    if (Array.isArray(persisted.marketingReferrals) && persisted.marketingReferrals.length > 0) {
      this.marketingReferrals = persisted.marketingReferrals;
    }
    if (Array.isArray(persisted.marketingReferralPayouts)) {
      this.marketingReferralPayouts = persisted.marketingReferralPayouts;
    }
    if (persisted.aiGuardrailConfig && typeof persisted.aiGuardrailConfig === 'object') {
      const cfg = persisted.aiGuardrailConfig;
      this.aiGuardrailConfig = {
        publicCareerCounselorEnabled:
          typeof cfg.publicCareerCounselorEnabled === 'boolean'
            ? cfg.publicCareerCounselorEnabled
            : DEFAULT_AI_GUARDRAIL_CONFIG.publicCareerCounselorEnabled,
        studentLearningAssistantEnabled:
          typeof cfg.studentLearningAssistantEnabled === 'boolean'
            ? cfg.studentLearningAssistantEnabled
            : DEFAULT_AI_GUARDRAIL_CONFIG.studentLearningAssistantEnabled,
        aiAssessmentAssistanceEnabled:
          typeof cfg.aiAssessmentAssistanceEnabled === 'boolean'
            ? cfg.aiAssessmentAssistanceEnabled
            : DEFAULT_AI_GUARDRAIL_CONFIG.aiAssessmentAssistanceEnabled,
        aiContentAssistanceEnabled:
          typeof cfg.aiContentAssistanceEnabled === 'boolean'
            ? cfg.aiContentAssistanceEnabled
            : DEFAULT_AI_GUARDRAIL_CONFIG.aiContentAssistanceEnabled,
        aiAutomationEnabled:
          typeof cfg.aiAutomationEnabled === 'boolean'
            ? cfg.aiAutomationEnabled
            : DEFAULT_AI_GUARDRAIL_CONFIG.aiAutomationEnabled,
        maxPublicSessionTurns: Math.min(
          100,
          Math.max(
            1,
            Number(cfg.maxPublicSessionTurns) ||
              DEFAULT_AI_GUARDRAIL_CONFIG.maxPublicSessionTurns
          )
        ),
        maxStudentDailyPrompts: Math.min(
          100,
          Math.max(
            1,
            Number(cfg.maxStudentDailyPrompts) ||
              DEFAULT_AI_GUARDRAIL_CONFIG.maxStudentDailyPrompts
          )
        ),
        maxAdminDailyDrafts: Math.min(
          200,
          Math.max(
            1,
            Number(cfg.maxAdminDailyDrafts) ||
              DEFAULT_AI_GUARDRAIL_CONFIG.maxAdminDailyDrafts
          )
        ),
        maxPromptChars: Math.min(
          1000,
          Math.max(
            120,
            Number(cfg.maxPromptChars) ||
              DEFAULT_AI_GUARDRAIL_CONFIG.maxPromptChars
          )
        ),
        monthlyTokenQuota: Math.min(
          5_000_000,
          Math.max(
            10_000,
            Number(cfg.monthlyTokenQuota) ||
              DEFAULT_AI_GUARDRAIL_CONFIG.monthlyTokenQuota
          )
        ),
        monthlyBudgetCapInr: 0,
        allowExternalPaidAi: false,
      };
    }
    if (persisted.aiUsage && typeof persisted.aiUsage === 'object') {
      const tbf = persisted.aiUsage.tokensByFeature ?? {};
      const cbf = persisted.aiUsage.callsByFeature ?? {};
      this.aiUsage = {
        publicSessionTurnsUsed: Math.max(
          0,
          Number(persisted.aiUsage.publicSessionTurnsUsed) || 0
        ),
        studentDailyPromptsUsed: Math.max(
          0,
          Number(persisted.aiUsage.studentDailyPromptsUsed) || 0
        ),
        adminDailyDraftsUsed: Math.max(
          0,
          Number(persisted.aiUsage.adminDailyDraftsUsed) || 0
        ),
        lastUsageDateIst:
          typeof persisted.aiUsage.lastUsageDateIst === 'string' &&
          persisted.aiUsage.lastUsageDateIst
            ? persisted.aiUsage.lastUsageDateIst
            : getTodayIstDateString(),
        careerCounselorSessionsCount: Math.max(
          0,
          Number(persisted.aiUsage.careerCounselorSessionsCount) || 0
        ),
        studentStudyAssistsCount: Math.max(
          0,
          Number(persisted.aiUsage.studentStudyAssistsCount) || 0
        ),
        assessmentAssistsCount: Math.max(
          0,
          Number(persisted.aiUsage.assessmentAssistsCount) || 0
        ),
        contentDraftsGeneratedCount: Math.max(
          0,
          Number(persisted.aiUsage.contentDraftsGeneratedCount) || 0
        ),
        automationRunsCount: Math.max(
          0,
          Number(persisted.aiUsage.automationRunsCount) || 0
        ),
        careerLeadsCapturedCount: Math.max(
          0,
          Number(persisted.aiUsage.careerLeadsCapturedCount) || 0
        ),
        totalEstimatedTokens: Math.max(
          0,
          Number(persisted.aiUsage.totalEstimatedTokens) || 0
        ),
        tokensByFeature: {
          PUBLIC_CAREER: Math.max(0, Number(tbf.PUBLIC_CAREER) || 0),
          STUDENT_LMS: Math.max(0, Number(tbf.STUDENT_LMS) || 0),
          ASSESSMENT_ASSIST: Math.max(0, Number(tbf.ASSESSMENT_ASSIST) || 0),
          CONTENT_DRAFT: Math.max(0, Number(tbf.CONTENT_DRAFT) || 0),
          AUTOMATION_ASSIST: Math.max(0, Number(tbf.AUTOMATION_ASSIST) || 0),
        },
        callsByFeature: {
          PUBLIC_CAREER: Math.max(0, Number(cbf.PUBLIC_CAREER) || 0),
          STUDENT_LMS: Math.max(0, Number(cbf.STUDENT_LMS) || 0),
          ASSESSMENT_ASSIST: Math.max(0, Number(cbf.ASSESSMENT_ASSIST) || 0),
          CONTENT_DRAFT: Math.max(0, Number(cbf.CONTENT_DRAFT) || 0),
          AUTOMATION_ASSIST: Math.max(0, Number(cbf.AUTOMATION_ASSIST) || 0),
        },
        recentLogs: Array.isArray(persisted.aiUsage.recentLogs)
          ? persisted.aiUsage.recentLogs.slice(0, 40)
          : [],
      };
    }
    if (Array.isArray(persisted.aiContentDrafts)) {
      this.aiContentDrafts = persisted.aiContentDrafts;
    }
    if (Array.isArray(persisted.aiAutomationDismissedIds)) {
      this.aiAutomationDismissedIds = persisted.aiAutomationDismissedIds.filter(
        (id): id is string => typeof id === 'string'
      );
    }
    if (typeof persisted.aiDraftSeq === 'number') {
      this.aiDraftSeq = Math.max(2, persisted.aiDraftSeq);
    }
    if (persisted.seoIndexingConfig && typeof persisted.seoIndexingConfig === 'object') {
      const seo = persisted.seoIndexingConfig;
      this.seoIndexingConfig = {
        allowSearchIndexing:
          typeof seo.allowSearchIndexing === 'boolean'
            ? seo.allowSearchIndexing
            : DEFAULT_SEO_INDEXING_CONFIG.allowSearchIndexing,
        canonicalOrigin:
          typeof seo.canonicalOrigin === 'string' && seo.canonicalOrigin.trim()
            ? seo.canonicalOrigin.trim()
            : DEFAULT_SEO_INDEXING_CONFIG.canonicalOrigin,
        defaultOgImage:
          typeof seo.defaultOgImage === 'string' && seo.defaultOgImage.trim()
            ? seo.defaultOgImage.trim()
            : DEFAULT_SEO_INDEXING_CONFIG.defaultOgImage,
        customNoindexPaths: Array.isArray(seo.customNoindexPaths)
          ? seo.customNoindexPaths.filter((p): p is string => typeof p === 'string')
          : [...DEFAULT_SEO_INDEXING_CONFIG.customNoindexPaths],
        siteName:
          typeof seo.siteName === 'string' && seo.siteName.trim()
            ? seo.siteName.trim()
            : DEFAULT_SEO_INDEXING_CONFIG.siteName,
      };
    }
    if (Array.isArray(persisted.seoRedirects)) {
      this.seoRedirects = persisted.seoRedirects;
    }
    if (persisted.passwordPolicy && typeof persisted.passwordPolicy === 'object') {
      const pp = persisted.passwordPolicy;
      this.passwordPolicy = {
        minLength: Math.max(8, Math.min(32, Number(pp.minLength) || DEFAULT_ADMIN_PASSWORD_POLICY.minLength)),
        requireUppercase: typeof pp.requireUppercase === 'boolean' ? pp.requireUppercase : DEFAULT_ADMIN_PASSWORD_POLICY.requireUppercase,
        requireLowercase: typeof pp.requireLowercase === 'boolean' ? pp.requireLowercase : DEFAULT_ADMIN_PASSWORD_POLICY.requireLowercase,
        requireNumber: typeof pp.requireNumber === 'boolean' ? pp.requireNumber : DEFAULT_ADMIN_PASSWORD_POLICY.requireNumber,
        requireSpecialChar: typeof pp.requireSpecialChar === 'boolean' ? pp.requireSpecialChar : DEFAULT_ADMIN_PASSWORD_POLICY.requireSpecialChar,
        rotationDays: Math.max(30, Math.min(365, Number(pp.rotationDays) || DEFAULT_ADMIN_PASSWORD_POLICY.rotationDays)),
        maxFailedLoginAttempts: Math.max(3, Math.min(10, Number(pp.maxFailedLoginAttempts) || DEFAULT_ADMIN_PASSWORD_POLICY.maxFailedLoginAttempts)),
        lockoutDurationMinutes: Math.max(5, Math.min(120, Number(pp.lockoutDurationMinutes) || DEFAULT_ADMIN_PASSWORD_POLICY.lockoutDurationMinutes)),
        sessionIdleTimeoutMinutes: Math.max(10, Math.min(240, Number(pp.sessionIdleTimeoutMinutes) || DEFAULT_ADMIN_PASSWORD_POLICY.sessionIdleTimeoutMinutes)),
        mandatoryMfaRoles: Array.isArray(pp.mandatoryMfaRoles)
          ? pp.mandatoryMfaRoles.filter((r): r is string => typeof r === 'string')
          : [...DEFAULT_ADMIN_PASSWORD_POLICY.mandatoryMfaRoles],
        updatedAt: typeof pp.updatedAt === 'string' ? pp.updatedAt : DEFAULT_ADMIN_PASSWORD_POLICY.updatedAt,
      };
    }
    if (Array.isArray(persisted.loginHistory) && persisted.loginHistory.length > 0) {
      this.loginHistory = persisted.loginHistory;
    }
    if (Array.isArray(persisted.paymentLinks)) {
      this.paymentLinks = persisted.paymentLinks;
    }
    if (Array.isArray(persisted.courseTransfers)) {
      this.courseTransfers = persisted.courseTransfers;
    }
    if (Array.isArray(persisted.studentSupportNotes)) {
      this.studentSupportNotes = persisted.studentSupportNotes;
    }
    if (Array.isArray(persisted.facultyAttendanceRecords)) {
      this.facultyAttendanceRecords = persisted.facultyAttendanceRecords;
    }
    if (
      persisted.studentSecurityMeta &&
      typeof persisted.studentSecurityMeta === 'object'
    ) {
      this.studentSecurityMeta = new Map(
        Object.entries(persisted.studentSecurityMeta)
      );
    }
    if (persisted.counters) {
      this.leadSeq = persisted.counters.leadSeq ?? this.leadSeq;
      this.admSeq = persisted.counters.admSeq ?? this.admSeq;
      this.stuSeq = persisted.counters.stuSeq ?? this.stuSeq;
      this.rcpSeq = persisted.counters.rcpSeq ?? this.rcpSeq;
      this.rfdSeq = persisted.counters.rfdSeq ?? this.rfdSeq;
      this.expSeq = persisted.counters.expSeq ?? this.expSeq;
      this.depSeq = persisted.counters.depSeq ?? this.depSeq;
      this.paySubSeq = persisted.counters.paySubSeq ?? this.paySubSeq;
      this.batchSeq = persisted.counters.batchSeq ?? this.batchSeq;
      this.noticeSeq = persisted.counters.noticeSeq ?? this.noticeSeq;
      this.materialSeq = persisted.counters.materialSeq ?? this.materialSeq;
      this.assignmentSeq = persisted.counters.assignmentSeq ?? this.assignmentSeq;
      this.categorySeq = persisted.counters.categorySeq ?? this.categorySeq;
      this.mediaSeq = persisted.counters.mediaSeq ?? this.mediaSeq;
      this.ebookOrderSeq = persisted.counters.ebookOrderSeq ?? this.ebookOrderSeq;
      this.partnerOrderSeq = persisted.counters.partnerOrderSeq ?? this.partnerOrderSeq;
      this.partnerTicketSeq = persisted.counters.partnerTicketSeq ?? this.partnerTicketSeq;
      this.partnerAppSeq = persisted.counters.partnerAppSeq ?? this.partnerAppSeq;
      this.hrStaffSeq = persisted.counters.hrStaffSeq ?? this.hrStaffSeq;
      this.hrLeaveSeq = persisted.counters.hrLeaveSeq ?? this.hrLeaveSeq;
      this.hrPayrollSeq = persisted.counters.hrPayrollSeq ?? this.hrPayrollSeq;
      this.mktCampaignSeq = persisted.counters.mktCampaignSeq ?? this.mktCampaignSeq;
      this.mktReferralSeq = persisted.counters.mktReferralSeq ?? this.mktReferralSeq;
      this.mktPayoutSeq = persisted.counters.mktPayoutSeq ?? this.mktPayoutSeq;
      this.paymentLinkSeq = persisted.counters.paymentLinkSeq ?? this.paymentLinkSeq;
      this.supportNoteSeq = persisted.counters.supportNoteSeq ?? this.supportNoteSeq;
      this.idCounter = persisted.counters.idCounter ?? this.idCounter;
    }

    // Re-sync public course media overrides from persisted course details
    for (const detail of this.courseDetailsMap.values()) {
      const source = detail.publishedData ?? detail.draftData;
      const overviewUrl =
        source.overviewYoutubeUrl ??
        source.promoVideoUrl ??
        source.youtubePreviewUrl ??
        null;
      const guideUrl =
        source.studentGuideYoutubeUrl ??
        source.studentGuideVideoUrl ??
        source.media?.studentGuideVideoUrl ??
        null;
      setDevPreviewCourseMedia(detail.slug, {
        bannerImageUrl:
          source.bannerImageUrl ?? source.media?.bannerImageUrl ?? null,
        overviewYoutubeUrl: overviewUrl,
        promoVideoUrl: overviewUrl,
        youtubePreviewUrl: overviewUrl,
        studentGuideYoutubeUrl: guideUrl,
        studentGuideVideoUrl: guideUrl,
        hasFreePreview: source.hasFreePreview ?? true,
        hasEbooksPdfs: source.hasEbooksPdfs ?? true,
        hasRecordedVideos: source.hasRecordedVideos ?? false,
        freePreviewTitle: source.freePreviewTitle ?? null,
        freePreviewContent: source.freePreviewContent ?? null,
      });
    }
  }

  persistNow(): void {
    this.persistState();
  }

  reloadFromStorage(): void {
    this.courseDetailsMap.clear();
    this.courseVersionsMap.clear();
    this.priceHistoryMap.clear();
    this.cmsPagesMap.clear();
    this.cmsPageVersionsMap.clear();
    this.seed();
    this.hydrateFromPersistence();
  }

  reset(): void {
    clearDevPreviewBundle();
    clearDevPreviewCourseMediaOverrides();
    this.adminUsers = [];
    this.adminRoles = [];
    this.adminSessions = [];
    this.adminAuditLogs = [];
    this.leads = [];
    this.admissions = [];
    this.studentProfiles.clear();
    this.studentMeta.clear();
    this.feePlans = [];
    this.receipts = [];
    this.refunds = [];
    this.expenses = [];
    this.bankDeposits = [];
    this.paymentSubmissions = [];
    this.batches = [];
    this.batchAssignments = [];
    this.attendanceRecords.clear();
    this.notices = [];
    this.lmsModules = [];
    this.lmsMaterials = [];
    this.lmsAssignments = [];
    this.lmsSubmissions = [];
    this.lmsProgress.clear();
    this.lmsDrmDevices = [];
    this.courseCategories = [];
    this.courseDetailsMap.clear();
    this.courseVersionsMap.clear();
    this.priceHistoryMap.clear();
    this.mediaAssets = [];
    this.cmsPagesMap.clear();
    this.cmsPageVersionsMap.clear();
    this.ebookCatalog = [];
    this.ebookOrders = [];
    this.founderProfile = cloneDefaultFounderProfile();
    this.partnerAccounts = [];
    this.partnerOrders = [];
    this.partnerSupportTickets = [];
    this.hrStaffProfiles = [];
    this.hrAttendanceRecords = [];
    this.hrLeaveRequests = [];
    this.hrPayrollRecords = [];
    this.hrPerformanceNotes = [];
    this.marketingCampaigns = [];
    this.marketingCoupons = [];
    this.marketingCouponRedemptions = [];
    this.marketingReferrals = [];
    this.marketingReferralPayouts = [];
    this.aiGuardrailConfig = { ...DEFAULT_AI_GUARDRAIL_CONFIG };
    this.aiUsage = {
      publicSessionTurnsUsed: 0,
      studentDailyPromptsUsed: 0,
      adminDailyDraftsUsed: 0,
      lastUsageDateIst: getTodayIstDateString(),
      careerCounselorSessionsCount: 0,
      studentStudyAssistsCount: 0,
      assessmentAssistsCount: 0,
      contentDraftsGeneratedCount: 0,
      automationRunsCount: 0,
      careerLeadsCapturedCount: 0,
      totalEstimatedTokens: 0,
      tokensByFeature: {
        PUBLIC_CAREER: 0,
        STUDENT_LMS: 0,
        ASSESSMENT_ASSIST: 0,
        CONTENT_DRAFT: 0,
        AUTOMATION_ASSIST: 0,
      },
      callsByFeature: {
        PUBLIC_CAREER: 0,
        STUDENT_LMS: 0,
        ASSESSMENT_ASSIST: 0,
        CONTENT_DRAFT: 0,
        AUTOMATION_ASSIST: 0,
      },
      recentLogs: [],
    };
    this.aiContentDrafts = [];
    this.aiAutomationDismissedIds = [];
    this.aiDraftSeq = 2;
    this.seoIndexingConfig = {
      ...DEFAULT_SEO_INDEXING_CONFIG,
      customNoindexPaths: [...DEFAULT_SEO_INDEXING_CONFIG.customNoindexPaths],
    };
    this.seoRedirects = [];
    this.passwordPolicy = {
      ...DEFAULT_ADMIN_PASSWORD_POLICY,
      mandatoryMfaRoles: [...DEFAULT_ADMIN_PASSWORD_POLICY.mandatoryMfaRoles],
    };
    this.loginHistory = [];
    this.paymentLinks = [];
    this.courseTransfers = [];
    this.studentSupportNotes = [];
    this.facultyAttendanceRecords = [];
    this.studentSecurityMeta.clear();
    this.leadSeq = 1045;
    this.admSeq = 110;
    this.stuSeq = 204;
    this.rcpSeq = 2;
    this.rfdSeq = 0;
    this.expSeq = 3;
    this.depSeq = 1;
    this.paySubSeq = 2;
    this.batchSeq = 3;
    this.noticeSeq = 3;
    this.materialSeq = 4;
    this.assignmentSeq = 3;
    this.categorySeq = 4;
    this.mediaSeq = 2;
    this.ebookOrderSeq = 100;
    this.partnerOrderSeq = 102;
    this.partnerTicketSeq = 202;
    this.partnerAppSeq = 5;
    this.hrStaffSeq = 5;
    this.hrLeaveSeq = 2;
    this.hrPayrollSeq = 3;
    this.mktCampaignSeq = 4;
    this.mktReferralSeq = 103;
    this.mktPayoutSeq = 2;
    this.paymentLinkSeq = 102;
    this.supportNoteSeq = 302;
    this.idCounter = 900;
    this.previewSessionStartedAt = '';
    this.seed();
    devPreviewExamsStore.reset();
    this.registerExamsProgressionBridge();
  }

  private sessionTimestampOffset(deltaSeconds: number): string {
    const baseMs = this.previewSessionStartedAt
      ? new Date(this.previewSessionStartedAt).getTime()
      : Date.now();
    return new Date(baseMs + deltaSeconds * 1000).toISOString();
  }

  private nextId(): string {
    this.idCounter += 1;
    return makeUuid(this.idCounter);
  }

  private appendAdminAudit(input: {
    action: string;
    resourceType: string;
    resourceId: string | null;
    outcome?: 'success' | 'failure' | 'denied';
    metadata?: Record<string, string | number | boolean | null>;
  }): void {
    const nowIso = new Date().toISOString();
    this.adminAuditLogs.unshift({
      id: `audit-preview-${this.nextId().slice(-6)}`,
      occurredAt: nowIso,
      actorUserId: DEV_PREVIEW_ADMIN_USER.id,
      actorEmail: DEV_PREVIEW_ADMIN_USER.email,
      actorDisplayName: DEV_PREVIEW_ADMIN_USER.displayName,
      actorRoleSnapshot: [...DEV_PREVIEW_ADMIN_USER.roles],
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      outcome: input.outcome ?? 'success',
      requestId: `req-preview-${this.idCounter}`,
      userAgent: 'Development Preview Shell',
      metadata: { mode: 'dev_preview', ...(input.metadata ?? {}) },
    });
  }

  private counselorLabel(id: string | null): string | null {
    if (!id) return null;
    const match = COUNSELORS.find((c) => c.id === id);
    return match ? match.displayName || match.email : null;
  }

  private seed(): void {
    this.previewSessionStartedAt = new Date().toISOString();
    this.ebookCatalog = createSeededEbooks();
    this.ebookOrders = [];
    this.founderProfile = cloneDefaultFounderProfile();
    this.partnerAccounts = createSeededPartnerAccounts();
    this.partnerOrders = createSeededPartnerOrders();
    this.partnerSupportTickets = createSeededPartnerSupportTickets();
    this.hrStaffProfiles = createSeededHrStaffProfiles();
    this.hrAttendanceRecords = createSeededHrAttendance();
    this.hrLeaveRequests = createSeededHrLeaveRequests();
    this.hrPayrollRecords = createSeededHrPayrollRecords();
    this.hrPerformanceNotes = createSeededHrPerformanceNotes();
    this.marketingCampaigns = createSeededMarketingCampaigns();
    this.marketingCoupons = createSeededMarketingCoupons();
    this.marketingCouponRedemptions = createSeededCouponRedemptions();
    this.marketingReferrals = createSeededMarketingReferrals();
    this.marketingReferralPayouts = createSeededReferralPayouts();
    this.aiGuardrailConfig = { ...DEFAULT_AI_GUARDRAIL_CONFIG };
    this.aiUsage = {
      publicSessionTurnsUsed: 0,
      studentDailyPromptsUsed: 0,
      lastUsageDateIst: getTodayIstDateString(),
      careerCounselorSessionsCount: 0,
      studentStudyAssistsCount: 0,
      careerLeadsCapturedCount: 0,
    };
    this.seoIndexingConfig = {
      ...DEFAULT_SEO_INDEXING_CONFIG,
      customNoindexPaths: [...DEFAULT_SEO_INDEXING_CONFIG.customNoindexPaths],
    };
    this.seoRedirects = createSeededSeoRedirects();
    const cOwner = COUNSELORS[0]!;
    const cPriya = COUNSELORS[1]!;
    const cRohit = COUNSELORS[2]!;

    this.adminRoles = [
      {
        id: 'role-owner',
        roleKey: 'OWNER',
        name: 'Owner',
        description:
          'Full Master Admin, Course, CMS, CRM, Finance, Academics, and LMS governance.',
        isSystemManaged: true,
        assignedUserCount: 1,
        permissions: [...DEV_PREVIEW_ADMIN_USER.permissions],
        createdAt: hoursFromNow(-720),
        updatedAt: hoursFromNow(-12),
      },
      {
        id: 'role-super-admin',
        roleKey: 'SUPER_ADMIN',
        name: 'Super Admin',
        description:
          'Senior institutional operations governance across admins, finance, academics, and courses.',
        isSystemManaged: true,
        assignedUserCount: 0,
        permissions: DEV_PREVIEW_ADMIN_USER.permissions.filter(
          (p) => p !== 'roles.manage'
        ),
        createdAt: hoursFromNow(-720),
        updatedAt: hoursFromNow(-12),
      },
      {
        id: 'role-admin',
        roleKey: 'ADMIN',
        name: 'Operations Admin',
        description:
          'Day-to-day admissions, student records, fee receipts, expenses, and batch administration.',
        isSystemManaged: true,
        assignedUserCount: 0,
        permissions: [
          'dashboard.view',
          'admins.view',
          'courses.view',
          'courses.update',
          'crm.leads.view',
          'crm.leads.create',
          'crm.leads.update',
          'crm.leads.assign',
          'crm.followups.manage',
          'crm.leads.convert',
          'admissions.view',
          'admissions.create',
          'admissions.update',
          'students.view',
          'students.update',
          'fees.view',
          'fees.collect',
          'fees.plan.manage',
          'expenses.manage',
          'batches.view',
          'batches.manage',
          'attendance.view',
          'attendance.mark',
          'lms.view',
          'lms.manage',
          'reports.view',
          'reports.export',
          'support.view',
          'support.manage',
        ],
        createdAt: hoursFromNow(-720),
        updatedAt: hoursFromNow(-12),
      },
      {
        id: 'role-content-manager',
        roleKey: 'CONTENT_MANAGER',
        name: 'Content Manager',
        description:
          'Manages website CMS blocks, SEO controls, announcements, FAQs, and scheduled publishing.',
        isSystemManaged: true,
        assignedUserCount: 0,
        permissions: [
          'dashboard.view',
          'courses.view',
          'cms.view',
          'cms.update',
          'cms.publish',
          'cms.history.view',
          'website.view',
          'website.update',
          'media.view',
          'media.upload',
          'reports.view',
        ],
        createdAt: hoursFromNow(-720),
        updatedAt: hoursFromNow(-12),
      },
      {
        id: 'role-course-manager',
        roleKey: 'COURSE_MANAGER',
        name: 'Course Manager',
        description:
          'Manages course catalogue, syllabi, versions, pricing drafts, LMS curriculum, and assignments.',
        isSystemManaged: true,
        assignedUserCount: 0,
        permissions: [
          'dashboard.view',
          'courses.view',
          'courses.create',
          'courses.update',
          'courses.publish',
          'courses.pricing.view',
          'courses.syllabus.update',
          'courses.versions.view',
          'lms.view',
          'lms.manage',
          'batches.view',
          'attendance.view',
          'reports.view',
        ],
        createdAt: hoursFromNow(-720),
        updatedAt: hoursFromNow(-12),
      },
      {
        id: 'role-content-editor',
        roleKey: 'CONTENT_EDITOR',
        name: 'Content Editor',
        description: 'Drafts and updates website CMS pages and course showcase descriptions.',
        isSystemManaged: true,
        assignedUserCount: 0,
        permissions: ['dashboard.view', 'courses.view', 'cms.view', 'cms.update'],
        createdAt: hoursFromNow(-720),
        updatedAt: hoursFromNow(-12),
      },
      {
        id: 'role-enquiry',
        roleKey: 'ENQUIRY_MANAGER',
        name: 'Enquiry & Admissions Manager',
        description: 'Manages CRM leads, counselor follow-ups, and student admissions.',
        isSystemManaged: true,
        assignedUserCount: 2,
        permissions: [
          'dashboard.view',
          'crm.leads.view',
          'crm.leads.create',
          'crm.leads.update',
          'crm.leads.assign',
          'crm.followups.manage',
          'crm.leads.convert',
          'admissions.view',
          'admissions.create',
          'admissions.update',
          'students.view',
          'support.view',
          'reports.view',
        ],
        createdAt: hoursFromNow(-720),
        updatedAt: hoursFromNow(-12),
      },
      {
        id: 'role-viewer',
        roleKey: 'VIEWER',
        name: 'Audit & Report Viewer',
        description: 'Read-only access to dashboard overview, reports, and course catalogue.',
        isSystemManaged: true,
        assignedUserCount: 0,
        permissions: ['dashboard.view', 'courses.view', 'reports.view'],
        createdAt: hoursFromNow(-720),
        updatedAt: hoursFromNow(-12),
      },
    ];

    this.adminUsers = [
      {
        id: cOwner.id,
        firebaseUid: buildPreviewAdminUid(cOwner.email),
        email: cOwner.email,
        displayName: cOwner.displayName,
        status: 'active',
        mfaEnrolled: true,
        mfaEnrolledAt: hoursFromNow(-240),
        roles: ['OWNER'],
        lastLoginAt: this.previewSessionStartedAt,
        createdAt: hoursFromNow(-720),
        updatedAt: hoursFromNow(-12),
      },
      {
        id: cPriya.id,
        firebaseUid: buildPreviewAdminUid(cPriya.email),
        email: cPriya.email,
        displayName: cPriya.displayName,
        status: 'active',
        mfaEnrolled: true,
        mfaEnrolledAt: hoursFromNow(-180),
        roles: ['ENQUIRY_MANAGER'],
        lastLoginAt: hoursFromNow(-3),
        createdAt: hoursFromNow(-500),
        updatedAt: hoursFromNow(-24),
      },
      {
        id: cRohit.id,
        firebaseUid: buildPreviewAdminUid(cRohit.email),
        email: cRohit.email,
        displayName: cRohit.displayName,
        status: 'active',
        mfaEnrolled: false,
        mfaEnrolledAt: null,
        roles: ['ENQUIRY_MANAGER'],
        lastLoginAt: hoursFromNow(-7),
        createdAt: hoursFromNow(-480),
        updatedAt: hoursFromNow(-36),
      },
    ];

    this.adminSessions = [
      {
        id: '00000000-0000-4000-8000-000000000099',
        adminUserId: cOwner.id,
        adminEmail: cOwner.email,
        adminDisplayName: cOwner.displayName,
        adminRoles: ['OWNER'],
        state: 'active',
        status: 'active',
        isCurrentSession: true,
        createdAt: this.previewSessionStartedAt,
        lastActivityAt: this.previewSessionStartedAt,
        idleExpiresAt: this.sessionTimestampOffset(3600),
        absoluteExpiresAt: this.sessionTimestampOffset(8 * 3600),
        mfaVerifiedAt: this.previewSessionStartedAt,
        revokedAt: null,
        revokedReason: null,
        userAgentSummary: 'Chrome / Development Preview Shell',
      },
      {
        id: '00000000-0000-4000-8000-000000000098',
        adminUserId: cPriya.id,
        adminEmail: cPriya.email,
        adminDisplayName: cPriya.displayName,
        adminRoles: ['ENQUIRY_MANAGER'],
        state: 'active',
        status: 'active',
        isCurrentSession: false,
        createdAt: hoursFromNow(-3),
        lastActivityAt: hoursFromNow(-1),
        idleExpiresAt: hoursFromNow(1),
        absoluteExpiresAt: hoursFromNow(5),
        mfaVerifiedAt: hoursFromNow(-3),
        revokedAt: null,
        revokedReason: null,
        userAgentSummary: 'Edge / Varanasi Admissions Desk',
      },
    ];

    this.adminAuditLogs = [
      {
        id: 'preview-sec-1',
        occurredAt: this.previewSessionStartedAt,
        actorUserId: cOwner.id,
        actorEmail: cOwner.email,
        actorDisplayName: cOwner.displayName,
        actorRoleSnapshot: ['OWNER'],
        action: 'auth.login_success',
        resourceType: 'auth_session',
        resourceId: '00000000-0000-4000-8000-000000000099',
        outcome: 'success',
        requestId: 'req-preview-01',
        userAgent: 'AI Studio Dev Preview',
        metadata: { sessionState: 'active', mode: 'dev_preview' },
      },
      {
        id: 'preview-act-1',
        occurredAt: this.sessionTimestampOffset(-120),
        actorUserId: cOwner.id,
        actorEmail: cOwner.email,
        actorDisplayName: cOwner.displayName,
        actorRoleSnapshot: ['OWNER'],
        action: 'crm.lead_converted',
        resourceType: 'crm_lead',
        resourceId: makeUuid(5),
        outcome: 'success',
        requestId: 'req-preview-02',
        userAgent: 'AI Studio Dev Preview',
        metadata: { admissionNumber: 'EE-ADM-2026-0106', courseSlug: 'cae' },
      },
      {
        id: 'preview-act-2',
        occurredAt: hoursFromNow(-3),
        actorUserId: cPriya.id,
        actorEmail: cPriya.email,
        actorDisplayName: cPriya.displayName,
        actorRoleSnapshot: ['ENQUIRY_MANAGER'],
        action: 'auth.login_success',
        resourceType: 'auth_session',
        resourceId: '00000000-0000-4000-8000-000000000098',
        outcome: 'success',
        requestId: 'req-preview-03',
        userAgent: 'Edge / Varanasi Admissions Desk',
        metadata: { sessionState: 'active', mode: 'dev_preview' },
      },
      {
        id: 'preview-act-3',
        occurredAt: hoursFromNow(-7),
        actorUserId: cRohit.id,
        actorEmail: cRohit.email,
        actorDisplayName: cRohit.displayName,
        actorRoleSnapshot: ['ENQUIRY_MANAGER'],
        action: 'crm.followup_logged',
        resourceType: 'crm_lead',
        resourceId: makeUuid(2),
        outcome: 'success',
        requestId: 'req-preview-04',
        userAgent: 'Chrome / Admissions Desk',
        metadata: { channel: 'CALL', mode: 'dev_preview' },
      },
    ];

    this.leads = [
      {
        id: makeUuid(1),
        leadRef: 'EE-LD-2026-01041',
        fullName: 'Ananya Tiwari',
        mobile: '9839123401',
        email: 'ananya.tiwari@example.com',
        cityOrArea: 'Lanka, Varanasi',
        qualification: 'Graduate (B.Com / B.A / B.Sc / BBA)',
        organizationName: null,
        courseSlug: 'cae',
        courseTitle: 'CAE',
        learningMode: 'Hybrid',
        source: 'WEBSITE_ADMISSION_FORM',
        sourceDetail: 'course-detail',
        utmSource: 'google',
        utmMedium: 'cpc',
        utmCampaign: 'varanasi-accounting-2026',
        status: 'COUNSELING_SCHEDULED',
        priority: 'HOT',
        temperature: 'HOT',
        assignedCounselorId: cOwner.id,
        assignedCounselorLabel: cOwner.displayName,
        nextFollowUpAt: hoursFromNow(2),
        nextAction: 'Conduct campus counseling demo & share installment schedule',
        lastContactedAt: hoursFromNow(-18),
        message: 'Interested in Online + Optional Varanasi classroom lab for CAE.',
        remarks: 'High intent learner; parents confirmed evening lab suitability.',
        closureReason: null,
        convertedAdmissionId: null,
        createdAt: hoursFromNow(-30),
        updatedAt: hoursFromNow(-18),
        followUps: [
          {
            id: makeUuid(101),
            leadId: makeUuid(1),
            counselorUserId: cOwner.id,
            counselorLabel: cOwner.displayName,
            channel: 'CALL',
            summary: 'Explained CAE 6-module practical accounting curriculum and separate classroom fee.',
            outcome: 'Demo session scheduled',
            nextFollowUpAt: hoursFromNow(2),
            createdAt: hoursFromNow(-18),
          },
        ],
        statusHistory: [
          {
            id: makeUuid(201),
            leadId: makeUuid(1),
            previousStatus: 'NEW',
            nextStatus: 'COUNSELING_SCHEDULED',
            reason: 'Booked campus counseling slot for today.',
            changedByUserId: cOwner.id,
            changedByLabel: cOwner.displayName,
            createdAt: hoursFromNow(-18),
          },
        ],
      },
      {
        id: makeUuid(2),
        leadRef: 'EE-LD-2026-01042',
        fullName: 'Vikramaditya Yadav',
        mobile: '9415678902',
        email: 'vikram.yadav@example.com',
        cityOrArea: 'Sigra, Varanasi',
        qualification: 'Working Professional',
        organizationName: null,
        courseSlug: 'tallyprime-ultimate',
        courseTitle: 'TallyPrime Ultimate',
        learningMode: 'Online',
        source: 'CAREER_QUIZ',
        sourceDetail: 'career-assessment',
        utmSource: 'instagram',
        utmMedium: 'social',
        utmCampaign: 'career-quiz-launch',
        status: 'FOLLOW_UP_REQUIRED',
        priority: 'HOT',
        temperature: 'HOT',
        assignedCounselorId: cOwner.id,
        assignedCounselorLabel: cOwner.displayName,
        nextFollowUpAt: hoursFromNow(-5),
        nextAction: 'Call after 6:30 PM to confirm GST + TDS batch slot',
        lastContactedAt: hoursFromNow(-28),
        message: 'Career Assessment match: TallyPrime Ultimate (GST + TDS focus).',
        remarks: 'Working accountant looking for evening online live doubt sessions.',
        closureReason: null,
        convertedAdmissionId: null,
        createdAt: hoursFromNow(-48),
        updatedAt: hoursFromNow(-28),
        followUps: [
          {
            id: makeUuid(102),
            leadId: makeUuid(2),
            counselorUserId: cPriya.id,
            counselorLabel: cPriya.displayName,
            channel: 'WHATSAPP',
            summary: 'Shared TallyPrime Ultimate fee breakdown and syllabus highlights.',
            outcome: 'Requested callback after office hours',
            nextFollowUpAt: hoursFromNow(-5),
            createdAt: hoursFromNow(-28),
          },
        ],
        statusHistory: [
          {
            id: makeUuid(202),
            leadId: makeUuid(2),
            previousStatus: 'NEW',
            nextStatus: 'FOLLOW_UP_REQUIRED',
            reason: 'Needs evening callback confirmation.',
            changedByUserId: cPriya.id,
            changedByLabel: cPriya.displayName,
            createdAt: hoursFromNow(-28),
          },
        ],
      },
      {
        id: makeUuid(3),
        leadRef: 'EE-LD-2026-01043',
        fullName: 'Shruti Jaiswal',
        mobile: '8874221103',
        email: 'shruti.jaiswal@example.com',
        cityOrArea: 'Prayagraj, UP',
        qualification: '12th Pass',
        organizationName: null,
        courseSlug: 'adfa',
        courseTitle: 'ADFA',
        learningMode: 'Online',
        source: 'WEBSITE_ADMISSION_FORM',
        sourceDetail: 'hero',
        utmSource: 'direct',
        utmMedium: null,
        utmCampaign: null,
        status: 'NEW',
        priority: 'HIGH',
        temperature: 'WARM',
        assignedCounselorId: cPriya.id,
        assignedCounselorLabel: cPriya.displayName,
        nextFollowUpAt: hoursFromNow(3),
        nextAction: 'Introductory counseling call & share ADFA brochure on WhatsApp',
        lastContactedAt: null,
        message: 'Looking for 12-month comprehensive accounting diploma online.',
        remarks: 'Outstation learner from Prayagraj; prefers pure Online mode.',
        closureReason: null,
        convertedAdmissionId: null,
        createdAt: hoursFromNow(-4),
        updatedAt: hoursFromNow(-4),
        followUps: [],
        statusHistory: [],
      },
      {
        id: makeUuid(4),
        leadRef: 'EE-LD-2026-01044',
        fullName: 'Rakesh Kumar Srivastava',
        mobile: '9918445504',
        email: 'rakesh.excel@example.com',
        cityOrArea: 'Bhelupur, Varanasi',
        qualification: 'Working Professional',
        organizationName: 'Kashi Traders Pvt Ltd',
        courseSlug: 'excel-expert',
        courseTitle: 'AI Powered Excel Expert',
        learningMode: 'Online',
        source: 'WEBSITE_CONTACT_FORM',
        sourceDetail: 'Admissions & Course Fees',
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        status: 'ADMISSION_IN_PROGRESS',
        priority: 'HIGH',
        temperature: 'HOT',
        assignedCounselorId: cRohit.id,
        assignedCounselorLabel: cRohit.displayName,
        nextFollowUpAt: hoursFromNow(1),
        nextAction: 'Collect UPI registration confirmation and activate LMS access',
        lastContactedAt: hoursFromNow(-6),
        message: 'Ready to join Excel analytics batch this week.',
        remarks: 'Employer sponsored; invoice copy required in company name.',
        closureReason: null,
        convertedAdmissionId: null,
        createdAt: hoursFromNow(-24),
        updatedAt: hoursFromNow(-6),
        followUps: [
          {
            id: makeUuid(104),
            leadId: makeUuid(4),
            counselorUserId: cRohit.id,
            counselorLabel: cRohit.displayName,
            channel: 'CALL',
            summary: 'Confirmed syllabus coverage of Pivot Tables, Power Query, and dashboards.',
            outcome: 'Fee approval received from learner',
            nextFollowUpAt: hoursFromNow(1),
            createdAt: hoursFromNow(-6),
          },
        ],
        statusHistory: [],
      },
      {
        id: makeUuid(5),
        leadRef: 'EE-LD-2026-01045',
        fullName: 'Saurabh Pandey',
        mobile: '7905334405',
        email: 'saurabh.p@example.com',
        cityOrArea: 'Pandeypur, Varanasi',
        qualification: 'Undergraduate (Pursuing)',
        organizationName: null,
        courseSlug: 'cae',
        courseTitle: 'CAE',
        learningMode: 'Hybrid',
        source: 'CAMPUS_WALKIN',
        sourceDetail: 'Varanasi Campus Desk',
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        status: 'CONVERTED',
        priority: 'MEDIUM',
        temperature: 'WARM',
        assignedCounselorId: cOwner.id,
        assignedCounselorLabel: cOwner.displayName,
        nextFollowUpAt: null,
        nextAction: null,
        lastContactedAt: hoursFromNow(-50),
        message: 'Visited campus with parents and confirmed CAE admission.',
        remarks: 'Admission completed and welcome kit issued.',
        closureReason: null,
        convertedAdmissionId: makeUuid(301),
        createdAt: hoursFromNow(-96),
        updatedAt: hoursFromNow(-50),
        followUps: [],
        statusHistory: [
          {
            id: makeUuid(205),
            leadId: makeUuid(5),
            previousStatus: 'ADMISSION_IN_PROGRESS',
            nextStatus: 'CONVERTED',
            reason: 'Converted to admission EE-ADM-2026-0106',
            changedByUserId: cOwner.id,
            changedByLabel: cOwner.displayName,
            createdAt: hoursFromNow(-50),
          },
        ],
      },
    ];

    this.admissions = [
      {
        ...DEFAULT_RECONCILED_REGISTER_FIELDS,
        id: makeUuid(301),
        admissionNumber: 'EE-ADM-2026-0106',
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        studentMobile: '7905334405',
        studentEmail: 'saurabh.p@example.com',
        sourceLeadId: makeUuid(5),
        courseSlug: 'cae',
        courseTitle: 'CAE',
        learningMode: 'Hybrid',
        batchCode: 'CAE-VNS-2026-M1',
        campusLocation: 'Varanasi Main Campus',
        onlineFeeInr: 4999,
        optionalClassroomOpted: true,
        optionalClassroomFeeInr: 6000,
        discountInr: 500,
        netPayableInr: 10499,
        paymentSummaryNote: 'Online fee paid + 1st optional classroom installment received',
        admissionStatus: 'CONFIRMED',
        digitalAccessStatus: 'ACTIVE',
        digitalAccessMonths: 12,
        remarks: 'Online and optional classroom fees itemized separately per policy.',
        registrationNo: 'EE/2026/0119',
        rollNo: 'CAE-M1-019',
        admissionDate: '2026-03-10',
        guardianName: 'Rajeshwar Pandey',
        guardianContact: '9415223344',
        academicQualification: 'Graduate (B.Com)',
        batchTiming: '08:00 AM – 09:30 AM (Morning)',
        kitIssued: true,
        kitIssuedDate: '2026-03-12',
        studyMaterialIssued: true,
        studyMaterialIssuedDate: '2026-03-12',
        giftOffered: false,
        giftNotes: null,
        installmentsJson: [
          {
            installmentNo: 1,
            amount: 4999,
            paidDate: '2026-03-10',
            receiptNo: 'EE-RCP-2026-0301',
            paymentMode: 'UPI',
            transactionRef: 'UTR606911223344',
            bankDetails: 'Empower Educare Primary Current A/C',
          },
        ],
        moduleExamRecordsJson: [
          {
            moduleNo: 1,
            moduleTitle: 'TallyPrime + GST Billing',
            assignmentSubmitted: true,
            maxMarks: 100,
            obtainedMarks: 86,
            examDate: '2026-04-02',
            passed: true,
          },
          {
            moduleNo: 2,
            moduleTitle: 'Advanced Excel & MIS Reporting',
            assignmentSubmitted: true,
            maxMarks: 100,
            obtainedMarks: 82,
            examDate: '2026-04-16',
            passed: true,
          },
        ],
        overallPercentage: 84,
        finalGrade: 'A',
        placementDetails: {
          companyName: null,
          location: null,
          jobRole: null,
          salary: null,
          placementDate: null,
          status: 'SEEKING',
        },
        studentPhotoUrl: null,
        documentsJson: [
          {
            id: 'doc-401-adm',
            title: 'Signed Admission Enrollment Form',
            documentType: 'ADMISSION_FORM',
            folderPath: 'Empower-Private-Student-Docs/EE-STU-2026-0201_Saurabh_Pandey',
            url: null,
            fileName: 'EE-ADM-2026-0106-form.pdf',
            mimeType: 'application/pdf',
            uploadedAt: hoursFromNow(-48),
            privateOnly: true,
          },
        ],
        admittedAt: hoursFromNow(-50),
        createdAt: hoursFromNow(-50),
        updatedAt: hoursFromNow(-50),
        enrollment: {
          id: makeUuid(451),
          enrollmentCode: 'EE-ENR-2026-0106',
          admissionId: makeUuid(301),
          studentId: makeUuid(401),
          courseSlug: 'cae',
          courseTitle: 'CAE',
          learningMode: 'Hybrid',
          batchCode: 'CAE-VNS-2026-M1',
          digitalAccessStatus: 'ACTIVE',
          accessValidUntil: hoursFromNow(24 * 365),
          createdAt: hoursFromNow(-50),
        },
      },
      {
        ...DEFAULT_RECONCILED_REGISTER_FIELDS,
        id: makeUuid(302),
        admissionNumber: 'EE-ADM-2026-0107',
        studentId: makeUuid(402),
        studentCode: 'EE-STU-2026-0202',
        studentName: 'Neha Agarwal',
        studentMobile: '9450112208',
        studentEmail: 'neha.agarwal@example.com',
        sourceLeadId: null,
        courseSlug: 'tallyprime-ultimate',
        courseTitle: 'AI Powered TallyPrime Ultimate',
        learningMode: 'Online',
        batchCode: 'TP-ONL-2026-B3',
        campusLocation: null,
        onlineFeeInr: 2999,
        optionalClassroomOpted: false,
        optionalClassroomFeeInr: null,
        discountInr: 0,
        netPayableInr: 2999,
        paymentSummaryNote: 'Online self-paced + guided enrollment paid in full',
        admissionStatus: 'CONFIRMED',
        digitalAccessStatus: 'PENDING_ACTIVATION',
        digitalAccessMonths: 9,
        remarks: 'Pure online enrollment; no classroom fee bundled.',
        registrationNo: 'EE/2026/0120',
        rollNo: 'TP-B3-012',
        admissionDate: '2026-03-14',
        guardianName: 'Suresh Agarwal',
        guardianContact: '9450332211',
        academicQualification: 'Graduate (B.Com)',
        batchTiming: '04:00 PM – 05:30 PM (Online Live)',
        admittedAt: hoursFromNow(-22),
        createdAt: hoursFromNow(-22),
        updatedAt: hoursFromNow(-22),
        enrollment: {
          id: makeUuid(452),
          enrollmentCode: 'EE-ENR-2026-0107',
          admissionId: makeUuid(302),
          studentId: makeUuid(402),
          courseSlug: 'tallyprime-ultimate',
          courseTitle: 'AI Powered TallyPrime Ultimate',
          learningMode: 'Online',
          batchCode: 'TP-ONL-2026-B3',
          digitalAccessStatus: 'PENDING_ACTIVATION',
          accessValidUntil: hoursFromNow(24 * 270),
          createdAt: hoursFromNow(-22),
        },
      },
      {
        ...DEFAULT_RECONCILED_REGISTER_FIELDS,
        id: makeUuid(303),
        admissionNumber: 'EE-ADM-2026-0108',
        studentId: makeUuid(403),
        studentCode: 'EE-STU-2026-0203',
        studentName: 'Ritesh Kumar',
        studentMobile: '9795114422',
        studentEmail: 'ritesh.kumar@example.com',
        sourceLeadId: null,
        courseSlug: 'ai-powered-adfa',
        courseTitle: 'AI-Powered ADFA',
        learningMode: 'Hybrid',
        batchCode: 'ADFA-VNS-2026-B2',
        campusLocation: 'Varanasi Main Campus',
        onlineFeeInr: 4999,
        optionalClassroomOpted: true,
        optionalClassroomFeeInr: 10500,
        discountInr: 499,
        netPayableInr: 15000,
        paymentSummaryNote: 'Awaiting fee plan creation and 1st installment.',
        admissionStatus: 'ACTIVE',
        digitalAccessStatus: 'ACTIVE',
        digitalAccessMonths: 18,
        remarks: 'New admission awaiting fee plan assignment.',
        registrationNo: 'EE/2026/0121',
        rollNo: 'ADFA-B2-008',
        admissionDate: '2026-03-18',
        guardianName: 'Mahesh Kumar',
        guardianContact: '9839556677',
        academicQualification: '12th Pass (Commerce)',
        batchTiming: '10:00 AM – 11:30 AM (Morning)',
        admittedAt: hoursFromNow(-12),
        createdAt: hoursFromNow(-12),
        updatedAt: hoursFromNow(-12),
        enrollment: {
          id: makeUuid(453),
          enrollmentCode: 'EE-ENR-2026-0108',
          admissionId: makeUuid(303),
          studentId: makeUuid(403),
          courseSlug: 'ai-powered-adfa',
          courseTitle: 'AI Powered ADFA',
          learningMode: 'Hybrid',
          batchCode: 'ADFA-VNS-2026-B2',
          digitalAccessStatus: 'ACTIVE',
          accessValidUntil: hoursFromNow(24 * 540),
          createdAt: hoursFromNow(-12),
        },
      },
      {
        ...DEFAULT_RECONCILED_REGISTER_FIELDS,
        id: makeUuid(304),
        admissionNumber: 'EE-ADM-2026-0109',
        studentId: makeUuid(402),
        studentCode: 'EE-STU-2026-0202',
        studentName: 'Neha Agarwal',
        studentMobile: '9450112208',
        studentEmail: 'neha.agarwal@example.com',
        sourceLeadId: null,
        courseSlug: 'boc-basic-of-computer',
        courseTitle: 'AI Powered BOC (Basic of Computer)',
        learningMode: 'Online',
        batchCode: null,
        campusLocation: null,
        onlineFeeInr: 1499,
        optionalClassroomOpted: false,
        optionalClassroomFeeInr: null,
        discountInr: 0,
        netPayableInr: 1499,
        paymentSummaryNote: 'Additional course enrollment under existing Student ID',
        admissionStatus: 'ACTIVE',
        digitalAccessStatus: 'ACTIVE',
        digitalAccessMonths: 6,
        remarks: 'Multi-course learner enrolled in BOC alongside TallyPrime Ultimate.',
        guardianName: 'Suresh Agarwal',
        guardianContact: '9450332211',
        academicQualification: 'Graduate (B.Com)',
        admittedAt: hoursFromNow(-10),
        createdAt: hoursFromNow(-10),
        updatedAt: hoursFromNow(-10),
        enrollment: {
          id: makeUuid(454),
          enrollmentCode: 'EE-ENR-2026-0109',
          admissionId: makeUuid(304),
          studentId: makeUuid(402),
          courseSlug: 'boc-basic-of-computer',
          courseTitle: 'AI Powered BOC (Basic of Computer)',
          learningMode: 'Online',
          batchCode: null,
          digitalAccessStatus: 'ACTIVE',
          accessValidUntil: hoursFromNow(24 * 180),
          createdAt: hoursFromNow(-10),
        },
      },
      {
        ...DEFAULT_RECONCILED_REGISTER_FIELDS,
        id: makeUuid(305),
        admissionNumber: 'EE-ADM-2026-0110',
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        studentMobile: '7905334405',
        studentEmail: 'saurabh.p@example.com',
        sourceLeadId: null,
        courseSlug: 'tallyprime-ultimate',
        courseTitle: 'AI Powered TallyPrime Ultimate',
        learningMode: 'Online',
        batchCode: null,
        campusLocation: null,
        onlineFeeInr: 2999,
        optionalClassroomOpted: false,
        optionalClassroomFeeInr: null,
        discountInr: 0,
        netPayableInr: 2999,
        paymentSummaryNote: 'Additional TallyPrime Ultimate online course under existing Student ID',
        admissionStatus: 'ACTIVE',
        digitalAccessStatus: 'ACTIVE',
        digitalAccessMonths: 9,
        remarks: 'Added as second active course under Saurabh Pandey without duplicating Student ID.',
        guardianName: 'Rajeshwar Pandey',
        guardianContact: '9415223344',
        academicQualification: 'Graduate (B.Com)',
        admittedAt: hoursFromNow(-8),
        createdAt: hoursFromNow(-8),
        updatedAt: hoursFromNow(-8),
        enrollment: {
          id: makeUuid(455),
          enrollmentCode: 'EE-ENR-2026-0110',
          admissionId: makeUuid(305),
          studentId: makeUuid(401),
          courseSlug: 'tallyprime-ultimate',
          courseTitle: 'AI Powered TallyPrime Ultimate',
          learningMode: 'Online',
          batchCode: null,
          digitalAccessStatus: 'ACTIVE',
          accessValidUntil: hoursFromNow(24 * 270),
          createdAt: hoursFromNow(-8),
        },
      },
    ];

    // Seed Phase 4.0 Student Profiles & Core Metadata
    this.studentMeta.set(makeUuid(401), {
      dateOfBirth: '2003-08-14',
      qualification: 'Graduate (B.Com)',
      cityOrArea: 'Varanasi Main Campus',
    });
    this.studentMeta.set(makeUuid(402), {
      dateOfBirth: '2002-11-05',
      qualification: 'Graduate (B.Com)',
      cityOrArea: 'Lanka, Varanasi',
    });
    this.studentMeta.set(makeUuid(403), {
      dateOfBirth: '2004-02-19',
      qualification: '12th Pass (Commerce)',
      cityOrArea: 'Varanasi Main Campus',
    });

    this.studentProfiles.set(makeUuid(401), {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      studentId: makeUuid(401),
      guardianName: 'Rajeshwar Pandey',
      guardianMobile: '9415223344',
      guardianContact: '9415223344',
      guardianRelation: 'Father',
      address: 'Sigra, Varanasi, Uttar Pradesh 221010',
      status: 'ACTIVE',
      remarks: 'Attends morning hybrid practical lab batch.',
      registrationNo: 'EE/2026/0119',
      rollNo: 'CAE-M1-019',
      admissionDate: '2026-03-10',
      academicQualification: 'Graduate (B.Com)',
      batchTiming: '08:00 AM – 09:30 AM (Morning)',
      kitIssued: true,
      kitIssuedDate: '2026-03-12',
      studyMaterialIssued: true,
      studyMaterialIssuedDate: '2026-03-12',
      installmentsJson: [
        {
          installmentNo: 1,
          amount: 4999,
          paidDate: '2026-03-10',
          receiptNo: 'EE-RCP-2026-0301',
          paymentMode: 'UPI',
          transactionRef: 'UTR606911223344',
          bankDetails: 'Empower Educare Primary Current A/C',
        },
      ],
      moduleExamRecordsJson: [
        {
          moduleNo: 1,
          moduleTitle: 'TallyPrime + GST Billing',
          assignmentSubmitted: true,
          maxMarks: 100,
          obtainedMarks: 86,
          examDate: '2026-04-02',
          passed: true,
        },
        {
          moduleNo: 2,
          moduleTitle: 'Advanced Excel & MIS Reporting',
          assignmentSubmitted: true,
          maxMarks: 100,
          obtainedMarks: 82,
          examDate: '2026-04-16',
          passed: true,
        },
      ],
      overallPercentage: 84,
      finalGrade: 'A',
      placementDetails: {
        companyName: null,
        location: null,
        jobRole: null,
        salary: null,
        placementDate: null,
        status: 'SEEKING',
      },
      documentsJson: [
        {
          id: 'doc-401-adm',
          title: 'Signed Admission Enrollment Form',
          documentType: 'ADMISSION_FORM',
          folderPath: 'Empower-Private-Student-Docs/EE-STU-2026-0201_Saurabh_Pandey',
          url: null,
          fileName: 'EE-ADM-2026-0106-form.pdf',
          mimeType: 'application/pdf',
          uploadedAt: hoursFromNow(-48),
          privateOnly: true,
        },
      ],
      updatedByUserId: cOwner.id,
      updatedAt: hoursFromNow(-48),
    });
    this.studentProfiles.set(makeUuid(402), {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      studentId: makeUuid(402),
      guardianName: 'Suresh Agarwal',
      guardianMobile: '9450332211',
      guardianContact: '9450332211',
      guardianRelation: 'Father',
      address: 'Lanka, Varanasi, Uttar Pradesh 221005',
      status: 'ACTIVE',
      remarks: 'Online self-paced learner; full fee settled.',
      registrationNo: 'EE/2026/0120',
      rollNo: 'TP-B3-012',
      admissionDate: '2026-03-14',
      academicQualification: 'Graduate (B.Com)',
      batchTiming: '04:00 PM – 05:30 PM (Online Live)',
      updatedByUserId: cPriya.id,
      updatedAt: hoursFromNow(-20),
    });
    this.studentProfiles.set(makeUuid(403), {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      studentId: makeUuid(403),
      guardianName: 'Mahesh Kumar',
      guardianMobile: '9839556677',
      guardianContact: '9839556677',
      guardianRelation: 'Father',
      address: 'Bhelupur, Varanasi, Uttar Pradesh 221010',
      status: 'ACTIVE',
      remarks: 'Recently admitted to AI-Powered ADFA.',
      registrationNo: 'EE/2026/0121',
      rollNo: 'ADFA-B2-008',
      admissionDate: '2026-03-18',
      academicQualification: '12th Pass (Commerce)',
      batchTiming: '10:00 AM – 11:30 AM (Morning)',
      updatedByUserId: cRohit.id,
      updatedAt: hoursFromNow(-10),
    });

    // Seed Phase 4.0 Fee Plans (Installment + Full)
    const plan1Id = makeUuid(601);
    const inst1Id = makeUuid(611);
    const inst2Id = makeUuid(612);
    const plan2Id = makeUuid(602);
    const rcp1Id = makeUuid(621);
    const rcp2Id = makeUuid(622);

    this.feePlans = [
      {
        id: plan1Id,
        enrollmentId: makeUuid(451),
        enrollmentCode: 'EE-ENR-2026-0106',
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        courseId: null,
        courseTitle: 'CAE',
        onlineFeeInr: 4999,
        optionalClassroomOpted: true,
        optionalClassroomFeeInr: 6000,
        grossFeeInr: 10999,
        discountInr: 500,
        netPayableInr: 10499,
        paidAmountInr: 6499,
        balanceDueInr: 4000,
        planType: 'INSTALLMENT',
        status: 'PARTIAL',
        notes: 'Online course fee + 2 optional classroom installments.',
        installments: [
          {
            id: inst1Id,
            feePlanId: plan1Id,
            installmentNumber: 1,
            dueDate: hoursFromNow(-48),
            amountInr: 6499,
            paidAmountInr: 6499,
            remainingAmountInr: 0,
            status: 'PAID',
            remarks: 'Online fee + 1st classroom installment',
            createdAt: hoursFromNow(-50),
            updatedAt: hoursFromNow(-48),
          },
          {
            id: inst2Id,
            feePlanId: plan1Id,
            installmentNumber: 2,
            dueDate: hoursFromNow(24 * 25),
            amountInr: 4000,
            paidAmountInr: 0,
            remainingAmountInr: 4000,
            status: 'UPCOMING',
            remarks: 'Final optional classroom installment',
            createdAt: hoursFromNow(-50),
            updatedAt: hoursFromNow(-50),
          },
        ],
        createdAt: hoursFromNow(-50),
        updatedAt: hoursFromNow(-48),
      },
      {
        id: plan2Id,
        enrollmentId: makeUuid(452),
        enrollmentCode: 'EE-ENR-2026-0107',
        studentId: makeUuid(402),
        studentCode: 'EE-STU-2026-0202',
        studentName: 'Neha Agarwal',
        courseId: null,
        courseTitle: 'AI Powered TallyPrime Ultimate',
        onlineFeeInr: 2999,
        optionalClassroomOpted: false,
        optionalClassroomFeeInr: 0,
        grossFeeInr: 2999,
        discountInr: 0,
        netPayableInr: 2999,
        paidAmountInr: 2999,
        balanceDueInr: 0,
        planType: 'FULL',
        status: 'PAID',
        notes: 'Online course fee settled in one payment.',
        installments: [],
        createdAt: hoursFromNow(-22),
        updatedAt: hoursFromNow(-21),
      },
    ];

    this.receipts = [
      {
        id: rcp1Id,
        receiptNumber: 'RCP-2026-00001',
        feePlanId: plan1Id,
        installmentId: inst1Id,
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        courseTitle: 'CAE',
        feeComponent: 'COMBINED',
        amountInr: 6499,
        paymentMode: 'CASH',
        transactionRef: null,
        bankName: null,
        depositDate: null,
        paymentDate: hoursFromNow(-48),
        remarks: 'Online fee + 1st optional classroom installment received.',
        recordedBy: cOwner.id,
        recordedByLabel: cOwner.displayName,
        refundedAmountInr: 0,
        isVoided: false,
        voidReason: null,
        supersededByReceiptNumber: null,
        replacesReceiptNumber: null,
        createdAt: hoursFromNow(-48),
      },
      {
        id: rcp2Id,
        receiptNumber: 'RCP-2026-00002',
        feePlanId: plan2Id,
        installmentId: null,
        studentId: makeUuid(402),
        studentCode: 'EE-STU-2026-0202',
        studentName: 'Neha Agarwal',
        courseTitle: 'AI Powered TallyPrime Ultimate',
        feeComponent: 'ONLINE_FEE',
        amountInr: 2999,
        paymentMode: 'RAZORPAY',
        transactionRef: 'pay_Rzp2026Neha001',
        bankName: null,
        depositDate: null,
        paymentDate: hoursFromNow(-21),
        remarks: 'Full online course payment verified.',
        recordedBy: cPriya.id,
        recordedByLabel: cPriya.displayName,
        refundedAmountInr: 0,
        isVoided: false,
        voidReason: null,
        supersededByReceiptNumber: null,
        replacesReceiptNumber: null,
        createdAt: hoursFromNow(-21),
      },
    ];

    this.refunds = [];

    this.bankDeposits = [
      {
        id: makeUuid(681),
        depositCode: 'DEP-2026-00001',
        amountInr: 4000,
        bankAccountName: 'HDFC Bank Current A/c',
        depositDate: offsetIsoDate(-1),
        slipOrUtrRef: 'SLIP-VNS-2026-014',
        depositedBy: cOwner.displayName,
        notes: 'Counter fee cash deposited into institute current bank account.',
        recordedBy: cOwner.id,
        recordedByLabel: cOwner.displayName,
        createdAt: hoursFromNow(-24),
        updatedAt: hoursFromNow(-24),
      },
    ];

    this.paymentSubmissions = [
      {
        id: makeUuid(691),
        submissionRef: 'EE-PAY-2026-00001',
        paymentMethod: 'UPI_QR',
        studentOrAdmissionId: 'EE-STU-2026-0201',
        matchedStudentId: makeUuid(401),
        matchedFeePlanId: plan1Id,
        studentName: 'Saurabh Pandey',
        mobile: '+91 9839011223',
        courseSlug: 'cae',
        courseTitle: 'CAE (Certified Accounting Executive)',
        amountInr: 4000,
        utrOrReference: 'UTR432198765401',
        gatewayOrderId: null,
        gatewayPaymentId: null,
        gatewaySignatureVerified: false,
        paymentDate: todayIsoDate(),
        notes: '2nd optional classroom installment paid via Bank UPI QR.',
        status: 'PENDING_VERIFICATION',
        verifiedBy: null,
        verifiedByLabel: null,
        verifiedAt: null,
        verificationRemark: null,
        issuedReceiptId: null,
        issuedReceiptNumber: null,
        createdAt: hoursFromNow(-3),
        updatedAt: hoursFromNow(-3),
      },
      {
        id: makeUuid(692),
        submissionRef: 'EE-PAY-2026-00002',
        paymentMethod: 'RAZORPAY',
        studentOrAdmissionId: 'EE-ADM-2026-0108',
        matchedStudentId: makeUuid(403),
        matchedFeePlanId: null,
        studentName: 'Ritesh Kumar',
        mobile: '+91 9415223344',
        courseSlug: 'tallyprime-ultimate',
        courseTitle: 'AI Powered TallyPrime Ultimate',
        amountInr: 2999,
        utrOrReference: 'pay_RzpPreview202602',
        gatewayOrderId: 'order_RzpPreview202602',
        gatewayPaymentId: 'pay_RzpPreview202602',
        gatewaySignatureVerified: false,
        paymentDate: todayIsoDate(),
        notes: 'Online checkout reference awaiting Finance Desk verification.',
        status: 'PENDING_VERIFICATION',
        verifiedBy: null,
        verifiedByLabel: null,
        verifiedAt: null,
        verificationRemark: null,
        issuedReceiptId: null,
        issuedReceiptNumber: null,
        createdAt: hoursFromNow(-1),
        updatedAt: hoursFromNow(-1),
      },
    ];

    this.expenses = [
      {
        id: makeUuid(651),
        expenseNumber: 'EXP-2026-00001',
        category: 'RENT',
        vendorName: 'Kashi Commercial Complex',
        amountInr: 2500,
        expenseDate: hoursFromNow(-72),
        paymentMode: 'BANK_TRANSFER',
        description: 'Monthly lab utilities & facility upkeep contribution.',
        approvalStatus: 'APPROVED',
        recordedBy: cRohit.id,
        recordedByLabel: cRohit.displayName,
        approvedBy: cOwner.id,
        approvedByLabel: cOwner.displayName,
        approvedAt: hoursFromNow(-60),
        createdAt: hoursFromNow(-72),
        updatedAt: hoursFromNow(-60),
      },
      {
        id: makeUuid(652),
        expenseNumber: 'EXP-2026-00002',
        category: 'SOFTWARE',
        vendorName: 'Cloud LMS Infrastructure',
        amountInr: 1800,
        expenseDate: hoursFromNow(-18),
        paymentMode: 'CARD',
        description: 'Monthly digital classroom video hosting & backup storage.',
        approvalStatus: 'PENDING',
        recordedBy: cPriya.id,
        recordedByLabel: cPriya.displayName,
        approvedBy: null,
        approvedByLabel: null,
        approvedAt: null,
        createdAt: hoursFromNow(-18),
        updatedAt: hoursFromNow(-18),
      },
      {
        id: makeUuid(653),
        expenseNumber: 'EXP-2026-00003',
        category: 'PRINTING',
        vendorName: 'Varanasi Academic Press',
        amountInr: 1200,
        expenseDate: hoursFromNow(-36),
        paymentMode: 'UPI',
        description: 'Student practical workbooks & classroom registration forms.',
        approvalStatus: 'APPROVED',
        recordedBy: cRohit.id,
        recordedByLabel: cRohit.displayName,
        approvedBy: cOwner.id,
        approvedByLabel: cOwner.displayName,
        approvedAt: hoursFromNow(-30),
        createdAt: hoursFromNow(-36),
        updatedAt: hoursFromNow(-30),
      },
    ];

    // Seed Phase 5.0 Academic Batches, Timetables, Assignments, Attendance & Notices
    const batch1Id = makeUuid(701);
    const batch2Id = makeUuid(702);
    const batch3Id = makeUuid(703);
    const today = todayIsoDate();
    const yesterday = offsetIsoDate(-1);

    this.batches = [
      {
        id: batch1Id,
        batchCode: 'BCH-2026-0001',
        batchName: 'CAE Morning Hybrid Lab Batch A',
        courseId: null,
        courseTitle: 'CAE',
        mode: 'HYBRID',
        classroomLabel: 'Lab 01 · Varanasi Main Campus',
        facultyName: 'Ashish Verma',
        maxCapacity: 24,
        enrolledCount: 2,
        startDate: offsetIsoDate(-30),
        endDate: offsetIsoDate(150),
        scheduleSummary: 'Mon / Wed / Fri · 09:00–11:00 IST',
        status: 'ACTIVE',
        timetableSlots: [
          {
            id: makeUuid(711),
            batchId: batch1Id,
            dayOfWeek: 'MON',
            startTime: '09:00',
            endTime: '11:00',
            topicOrRoom: 'GST Practical Filing · Lab 01',
            facultyName: 'Ashish Verma',
          },
          {
            id: makeUuid(712),
            batchId: batch1Id,
            dayOfWeek: 'WED',
            startTime: '09:00',
            endTime: '11:00',
            topicOrRoom: 'TallyPrime Voucher Lab · Lab 01',
            facultyName: 'Ashish Verma',
          },
          {
            id: makeUuid(713),
            batchId: batch1Id,
            dayOfWeek: 'FRI',
            startTime: '09:00',
            endTime: '11:00',
            topicOrRoom: 'Excel Financial Modeling · Lab 02',
            facultyName: 'Priya Singh',
          },
        ],
        createdAt: hoursFromNow(-480),
        updatedAt: hoursFromNow(-12),
      },
      {
        id: batch2Id,
        batchCode: 'BCH-2026-0002',
        batchName: 'AI Powered TallyPrime Ultimate Online Cohort B3',
        courseId: null,
        courseTitle: 'AI Powered TallyPrime Ultimate',
        mode: 'ONLINE',
        classroomLabel: 'Live Zoom Classroom 02',
        facultyName: 'Priya Singh',
        maxCapacity: 40,
        enrolledCount: 1,
        startDate: offsetIsoDate(-14),
        endDate: offsetIsoDate(76),
        scheduleSummary: 'Tue / Thu / Sat · 18:30–20:00 IST',
        status: 'ACTIVE',
        timetableSlots: [
          {
            id: makeUuid(714),
            batchId: batch2Id,
            dayOfWeek: 'TUE',
            startTime: '18:30',
            endTime: '20:00',
            topicOrRoom: 'Inventory & Cost Centres · Zoom Room 2',
            facultyName: 'Priya Singh',
          },
          {
            id: makeUuid(715),
            batchId: batch2Id,
            dayOfWeek: 'THU',
            startTime: '18:30',
            endTime: '20:00',
            topicOrRoom: 'TDS & E-Way Bill Walkthrough · Zoom Room 2',
            facultyName: 'Priya Singh',
          },
        ],
        createdAt: hoursFromNow(-240),
        updatedAt: hoursFromNow(-8),
      },
      {
        id: batch3Id,
        batchCode: 'BCH-2026-0003',
        batchName: 'AI-Powered ADFA Weekend Intensive',
        courseId: null,
        courseTitle: 'AI-Powered ADFA',
        mode: 'CLASSROOM',
        classroomLabel: 'Smart Room 03 · Varanasi Main Campus',
        facultyName: 'Rohit Mishra',
        maxCapacity: 18,
        enrolledCount: 0,
        startDate: offsetIsoDate(10),
        endDate: offsetIsoDate(375),
        scheduleSummary: 'Sat / Sun · 10:00–13:00 IST',
        status: 'UPCOMING',
        timetableSlots: [
          {
            id: makeUuid(716),
            batchId: batch3Id,
            dayOfWeek: 'SAT',
            startTime: '10:00',
            endTime: '13:00',
            topicOrRoom: 'AI Prompting & Office Automation · Smart Room 03',
            facultyName: 'Rohit Mishra',
          },
        ],
        createdAt: hoursFromNow(-72),
        updatedAt: hoursFromNow(-6),
      },
    ];

    this.batchAssignments = [
      {
        assignmentId: makeUuid(721),
        batchId: batch1Id,
        studentId: makeUuid(401),
        enrollmentId: makeUuid(451),
        assignedDate: offsetIsoDate(-20),
        status: 'ACTIVE',
        transferNote: null,
      },
      {
        assignmentId: makeUuid(722),
        batchId: batch1Id,
        studentId: makeUuid(403),
        enrollmentId: makeUuid(453),
        assignedDate: offsetIsoDate(-5),
        status: 'ACTIVE',
        transferNote: 'Placed in morning hybrid lab for foundational modules.',
      },
      {
        assignmentId: makeUuid(723),
        batchId: batch2Id,
        studentId: makeUuid(402),
        enrollmentId: makeUuid(452),
        assignedDate: offsetIsoDate(-10),
        status: 'ACTIVE',
        transferNote: null,
      },
    ];

    // Seed yesterday & today attendance records so KPI cards show realistic live stats
    const seededAttendance: InternalAttendanceRecord[] = [
      {
        batchId: batch1Id,
        studentId: makeUuid(401),
        attendanceDate: yesterday,
        status: 'PRESENT',
        remarks: 'Completed GST GSTR-1 exercise on time.',
        markedBy: cOwner.id,
        markedByLabel: cOwner.displayName,
        markedAt: hoursFromNow(-24),
      },
      {
        batchId: batch1Id,
        studentId: makeUuid(403),
        attendanceDate: yesterday,
        status: 'LATE',
        remarks: 'Joined 10 minutes late.',
        markedBy: cOwner.id,
        markedByLabel: cOwner.displayName,
        markedAt: hoursFromNow(-24),
      },
      {
        batchId: batch1Id,
        studentId: makeUuid(401),
        attendanceDate: today,
        status: 'PRESENT',
        remarks: null,
        markedBy: cOwner.id,
        markedByLabel: cOwner.displayName,
        markedAt: hoursFromNow(-2),
      },
      {
        batchId: batch1Id,
        studentId: makeUuid(403),
        attendanceDate: today,
        status: 'PRESENT',
        remarks: null,
        markedBy: cOwner.id,
        markedByLabel: cOwner.displayName,
        markedAt: hoursFromNow(-2),
      },
      {
        batchId: batch2Id,
        studentId: makeUuid(402),
        attendanceDate: today,
        status: 'PRESENT',
        remarks: 'Attended live Zoom lab.',
        markedBy: cPriya.id,
        markedByLabel: cPriya.displayName,
        markedAt: hoursFromNow(-1),
      },
    ];
    for (const rec of seededAttendance) {
      this.attendanceRecords.set(
        `${rec.batchId}:${rec.studentId}:${rec.attendanceDate}`,
        rec
      );
    }

    this.notices = [
      {
        id: makeUuid(741),
        noticeCode: 'NTC-2026-0001',
        title: 'Monthly Practical Lab Assessment Schedule Published',
        body: 'All active CAE and ADFA classroom/hybrid batches will undergo practical TallyPrime & GST assessment next Friday from 09:00 AM IST. Carry your student ID card.',
        audience: 'STUDENTS',
        batchId: null,
        batchCode: null,
        batchName: null,
        priority: 'URGENT',
        publishedAt: hoursFromNow(-10),
        expiresAt: hoursFromNow(24 * 14),
        isActive: true,
        createdBy: cOwner.id,
        createdByLabel: cOwner.displayName,
        createdAt: hoursFromNow(-10),
        updatedAt: hoursFromNow(-10),
      },
      {
        id: makeUuid(742),
        noticeCode: 'NTC-2026-0002',
        title: 'Updated Excel Financial Modeling Workbook Available in LMS',
        body: 'Batch BCH-2026-0001 students can review the updated read-only workbook ahead of Friday lab session.',
        audience: 'BATCH_SPECIFIC',
        batchId: batch1Id,
        batchCode: 'BCH-2026-0001',
        batchName: 'CAE Morning Hybrid Lab Batch A',
        priority: 'IMPORTANT',
        publishedAt: hoursFromNow(-26),
        expiresAt: hoursFromNow(24 * 30),
        isActive: true,
        createdBy: cPriya.id,
        createdByLabel: cPriya.displayName,
        createdAt: hoursFromNow(-26),
        updatedAt: hoursFromNow(-26),
      },
      {
        id: makeUuid(743),
        noticeCode: 'NTC-2026-0003',
        title: 'Faculty Academic Review Meeting — Saturday 04:00 PM',
        body: 'All classroom and online instructors are requested to submit monthly batch attendance summaries prior to Saturday evening review.',
        audience: 'FACULTY',
        batchId: null,
        batchCode: null,
        batchName: null,
        priority: 'NORMAL',
        publishedAt: hoursFromNow(-40),
        expiresAt: null,
        isActive: true,
        createdBy: cOwner.id,
        createdByLabel: cOwner.displayName,
        createdAt: hoursFromNow(-40),
        updatedAt: hoursFromNow(-40),
      },
    ];

    // Seed Phase 6.0 Student LMS Curriculum, View-Only Materials, Assignments & Progress
    const publicCourses = listPublicCourses();
    const caeCourse =
      publicCourses.find(
        (c) =>
          c.id === 'crs-cae' ||
          c.slug === 'cae-certified-accounting-executive' ||
          c.slug === 'cae'
      ) ?? publicCourses[0];
    const tallyCourse =
      publicCourses.find(
        (c) =>
          c.id === 'crs-tally-ultimate' || c.slug === 'tallyprime-ultimate'
      ) ??
      publicCourses[1] ??
      publicCourses[0];
    const adfaCourse =
      publicCourses.find(
        (c) => c.id === 'crs-adfa' || c.slug === 'ai-powered-adfa'
      ) ??
      publicCourses[2] ??
      publicCourses[0];

    const caeId = caeCourse.id;
    const tallyId = tallyCourse.id;
    const adfaId = adfaCourse.id;

    const modCae1 = makeUuid(801);
    const modCae2 = makeUuid(802);
    const modTally1 = makeUuid(803);
    const modAdfa1 = makeUuid(804);

    const lesCae1 = makeUuid(811);
    const lesCae2 = makeUuid(812);
    const lesCae3 = makeUuid(813);
    const lesCae4 = makeUuid(814);
    const lesTally1 = makeUuid(815);
    const lesTally2 = makeUuid(816);
    const lesAdfa1 = makeUuid(817);

    this.lmsModules = [
      {
        id: modCae1,
        courseId: caeId,
        moduleNumber: 1,
        title: 'Foundations of Practical Accounting & Voucher Discipline',
        description:
          'Master real-world voucher classification, ledger grouping, and audit-ready journal documentation used in Indian SMEs.',
        isPublished: true,
        createdAt: hoursFromNow(-200),
        updatedAt: hoursFromNow(-120),
        lessons: [
          {
            id: lesCae1,
            moduleId: modCae1,
            courseId: caeId,
            lessonNumber: 1,
            title: 'Golden Rules in Live Business Vouchers',
            contentType: 'VIDEO',
            summary:
              'Step-by-step walkthrough of real purchase, sales, payment, and contra vouchers from trading and service firms.',
            bodyMarkdown:
              '## Session Objectives\n- Identify debit and credit impacts across trading and service invoices.\n- Separate capital expenditure from revenue expenditure accurately.\n- Maintain clean narration standards for audit verification.\n\n## Practice Checklist\n1. Review the 10 sample invoices in the View-Only Workbook.\n2. Record ledger groups before entering voucher dates.\n3. Verify trial balance totals match to the rupee.',
            videoEmbedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
            durationMinutes: 28,
            isPreview: true,
            isPublished: true,
            createdAt: hoursFromNow(-190),
            updatedAt: hoursFromNow(-100),
          },
          {
            id: lesCae2,
            moduleId: modCae1,
            courseId: caeId,
            lessonNumber: 2,
            title: 'Bank Reconciliation & Opening Balance Verification',
            contentType: 'READING',
            summary:
              'Structured operational guide for matching cashbook entries against monthly bank statements and clearing unpresented cheques.',
            bodyMarkdown:
              '## Why Bank Reconciliation Matters\nEvery month-end closing starts with a clean Bank Reconciliation Statement (BRS). Discrepancies usually stem from bank charges, NEFT/UPI timing differences, or uncleared cheques.\n\n## 4-Step Verification Routine\n- Export the bank statement in CSV/PDF format and verify opening balance.\n- Match high-value receipts and supplier payouts first.\n- Pass adjustment entries for bank charges and interest credited.\n- Archive the signed BRS summary in the monthly compliance folder.',
            videoEmbedUrl: null,
            durationMinutes: 18,
            isPreview: false,
            isPublished: true,
            createdAt: hoursFromNow(-185),
            updatedAt: hoursFromNow(-95),
          },
        ],
      },
      {
        id: modCae2,
        courseId: caeId,
        moduleNumber: 2,
        title: 'GST Compliance, GSTR-1 & ITC Reconciliation Lab',
        description:
          'Hands-on filing workflows for B2B/B2C invoicing, HSN summaries, and GSTR-2B input tax credit reconciliation.',
        isPublished: true,
        createdAt: hoursFromNow(-170),
        updatedAt: hoursFromNow(-80),
        lessons: [
          {
            id: lesCae3,
            moduleId: modCae2,
            courseId: caeId,
            lessonNumber: 1,
            title: 'GSTR-1 Preparation & HSN Summary Verification',
            contentType: 'VIDEO',
            summary:
              'Prepare error-free B2B, B2C, and Credit Note tables prior to portal upload.',
            bodyMarkdown:
              '## Key Takeaways\n- Validate party GSTIN checksums before generating JSON.\n- Cross-check taxable value against books of accounts.\n- Reconcile IGST, CGST, and SGST ledgers with sales register.',
            videoEmbedUrl: 'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE',
            durationMinutes: 34,
            isPreview: false,
            isPublished: true,
            createdAt: hoursFromNow(-160),
            updatedAt: hoursFromNow(-75),
          },
          {
            id: lesCae4,
            moduleId: modCae2,
            courseId: caeId,
            lessonNumber: 2,
            title: 'Practical GSTR-2B vs Purchase Register Exercise',
            contentType: 'PRACTICE',
            summary:
              'Identify eligible, ineligible, and mismatched input tax credit entries using our guided reconciliation sheet.',
            bodyMarkdown:
              '## Guided Lab Task\n- Compare the 15 supplier invoices against the GSTR-2B statement.\n- Flag missing invoices for supplier follow-up.\n- Compute net GST payable in cash vs electronic credit ledger.',
            videoEmbedUrl: null,
            durationMinutes: 25,
            isPreview: false,
            isPublished: true,
            createdAt: hoursFromNow(-150),
            updatedAt: hoursFromNow(-70),
          },
        ],
      },
      {
        id: modTally1,
        courseId: tallyId,
        moduleNumber: 1,
        title: 'TallyPrime Company Setup, Inventory & GST Masters',
        description:
          'Configure multi-godown inventory, stock groups, and GST tax classifications in TallyPrime.',
        isPublished: true,
        createdAt: hoursFromNow(-140),
        updatedAt: hoursFromNow(-60),
        lessons: [
          {
            id: lesTally1,
            moduleId: modTally1,
            courseId: tallyId,
            lessonNumber: 1,
            title: 'Configuring Company Features (F11) & GST Masters',
            contentType: 'VIDEO',
            summary:
              'Configure GST registration details, e-Invoicing flags, and invoice numbering series.',
            bodyMarkdown:
              '## Setup Checklist\n- Enable GST and set State + Regular registration type.\n- Configure HSN/SAC at stock group level.\n- Verify tax ledger auto-calculation on sample sales invoice.',
            videoEmbedUrl: 'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE',
            durationMinutes: 22,
            isPreview: true,
            isPublished: true,
            createdAt: hoursFromNow(-130),
            updatedAt: hoursFromNow(-55),
          },
          {
            id: lesTally2,
            moduleId: modTally1,
            courseId: tallyId,
            lessonNumber: 2,
            title: 'Cost Centres, Godown Transfers & Batch Tracking',
            contentType: 'READING',
            summary:
              'Track branch-level profitability and batch expiry dates cleanly inside TallyPrime.',
            bodyMarkdown:
              '## Branch Profitability Tracking\nEnable Cost Centres to allocate rent, salaries, and marketing spend accurately across departments.',
            videoEmbedUrl: null,
            durationMinutes: 20,
            isPreview: false,
            isPublished: true,
            createdAt: hoursFromNow(-120),
            updatedAt: hoursFromNow(-50),
          },
        ],
      },
      {
        id: modAdfa1,
        courseId: adfaId,
        moduleNumber: 1,
        title: 'AI Productivity Workflows for Finance & Office Teams',
        description:
          'Apply structured prompting, spreadsheet formulas, and automation templates responsibly.',
        isPublished: true,
        createdAt: hoursFromNow(-110),
        updatedAt: hoursFromNow(-45),
        lessons: [
          {
            id: lesAdfa1,
            moduleId: modAdfa1,
            courseId: adfaId,
            lessonNumber: 1,
            title: 'Structured Prompting for Financial Summaries & SOPs',
            contentType: 'READING',
            summary:
              'Draft accurate internal memos, checklist SOPs, and Excel formula explanations safely without exposing client PII.',
            bodyMarkdown:
              '## Safe AI Usage Policy\n- Never paste confidential client PAN, Aadhaar, or bank credentials into public tools.\n- Always verify numerical outputs against spreadsheet totals.',
            videoEmbedUrl: null,
            durationMinutes: 16,
            isPreview: true,
            isPublished: true,
            createdAt: hoursFromNow(-105),
            updatedAt: hoursFromNow(-40),
          },
        ],
      },
    ];

    this.lmsMaterials = [
      {
        id: makeUuid(831),
        materialCode: 'MAT-2026-0001',
        courseId: caeId,
        moduleId: modCae1,
        moduleTitle: 'Foundations of Practical Accounting & Voucher Discipline',
        title: 'Empower Educare Practical Accounting Handbook (View-Only Edition)',
        resourceType: 'EBOOK',
        viewOnlyUrl: '/viewer/cae-practical-accounting-handbook-v2',
        versionLabel: 'v2.1',
        versionNotes:
          'Updated with FY 2026-27 GST voucher narration examples and trial balance verification checklist.',
        licenseTier: 'STUDENT_INDIVIDUAL',
        allowOfflineVault: true,
        allowAuthorizedPrint: false,
        maxDevices: 2,
        isActive: true,
        createdAt: hoursFromNow(-180),
        updatedAt: hoursFromNow(-90),
      },
      {
        id: makeUuid(832),
        materialCode: 'MAT-2026-0002',
        courseId: caeId,
        moduleId: modCae2,
        moduleTitle: 'GST Compliance, GSTR-1 & ITC Reconciliation Lab',
        title: 'GSTR-1 & GSTR-2B Reconciliation Reference Slides',
        resourceType: 'SLIDES',
        viewOnlyUrl: 'https://viewer.empowereducare.com/materials/cae-gst-reconciliation-slides',
        versionLabel: 'v1.4',
        versionNotes:
          'Added IMS invoice matching flow and revised HSN summary verification slides.',
        licenseTier: 'FRANCHISEE_PARTNER',
        allowOfflineVault: true,
        allowAuthorizedPrint: true,
        maxDevices: 2,
        isActive: true,
        createdAt: hoursFromNow(-150),
        updatedAt: hoursFromNow(-70),
      },
      {
        id: makeUuid(833),
        materialCode: 'MAT-2026-0003',
        courseId: caeId,
        moduleId: modCae2,
        moduleTitle: 'GST Compliance, GSTR-1 & ITC Reconciliation Lab',
        title: 'Monthly Tax Compliance Practice Workbook',
        resourceType: 'WORKBOOK',
        viewOnlyUrl:
          'https://drive.google.com/file/d/1eeCaeWorkbook2026ViewOnly/preview',
        versionLabel: 'v1.1',
        versionNotes:
          'Controlled Google Drive view-only workbook: added 15 sample GSTR-2B reconciliation ledger exercises.',
        licenseTier: 'STUDENT_INDIVIDUAL',
        allowOfflineVault: true,
        allowAuthorizedPrint: false,
        maxDevices: 2,
        isActive: true,
        createdAt: hoursFromNow(-140),
        updatedAt: hoursFromNow(-65),
      },
      {
        id: makeUuid(834),
        materialCode: 'MAT-2026-0004',
        courseId: tallyId,
        moduleId: modTally1,
        moduleTitle: 'TallyPrime Company Setup, Inventory & GST Masters',
        title: 'TallyPrime Shortcut & Voucher Master Notes',
        resourceType: 'PDF_NOTES',
        viewOnlyUrl: '/viewer/tallyprime-voucher-master-notes-v1',
        versionLabel: 'v1.2',
        versionNotes:
          'Includes TallyPrime 5.x Go To (Alt+G) report shortcuts and GST ledger grouping chart.',
        licenseTier: 'STUDENT_INDIVIDUAL',
        allowOfflineVault: true,
        allowAuthorizedPrint: false,
        maxDevices: 2,
        isActive: true,
        createdAt: hoursFromNow(-120),
        updatedAt: hoursFromNow(-50),
      },
      {
        id: makeUuid(835),
        materialCode: 'AUD-2026-0001',
        courseId: caeId,
        moduleId: modCae1,
        moduleTitle: 'Foundations of Practical Accounting & Voucher Discipline',
        title: 'NotebookLM Audio Overview: Practical Voucher Entry & Ledger Balancing',
        resourceType: 'AUDIO',
        viewOnlyUrl: '/audio/cae-voucher-entry-notebooklm-overview.mp3',
        versionLabel: 'v1.0',
        durationMinutes: 14,
        topicNotes:
          'Topic audio discussion covering real-world voucher classification, narration discipline, and trial balance checks.',
        licenseTier: 'STUDENT_INDIVIDUAL',
        allowOfflineVault: true,
        allowAuthorizedPrint: false,
        maxDevices: 2,
        isActive: true,
        createdAt: hoursFromNow(-96),
        updatedAt: hoursFromNow(-48),
      },
      {
        id: makeUuid(836),
        materialCode: 'AUD-2026-0002',
        courseId: caeId,
        moduleId: modCae2,
        moduleTitle: 'GST Compliance, GSTR-1 & ITC Reconciliation Lab',
        title: 'NotebookLM Audio Deep Dive: GSTR-1 vs GSTR-2B ITC Reconciliation',
        resourceType: 'AUDIO',
        viewOnlyUrl: '/audio/cae-gst-itc-reconciliation-notebooklm.mp3',
        versionLabel: 'v1.0',
        durationMinutes: 18,
        topicNotes:
          'Step-by-step revision audio on matching purchase registers against GSTR-2B and avoiding common ITC mismatches.',
        licenseTier: 'STUDENT_INDIVIDUAL',
        allowOfflineVault: true,
        allowAuthorizedPrint: false,
        maxDevices: 2,
        isActive: true,
        createdAt: hoursFromNow(-72),
        updatedAt: hoursFromNow(-36),
      },
      {
        id: makeUuid(837),
        materialCode: 'AUD-2026-0003',
        courseId: tallyId,
        moduleId: modTally1,
        moduleTitle: 'TallyPrime Company Setup, Inventory & GST Masters',
        title: 'NotebookLM Topic Audio: TallyPrime Company Masters & GST Setup',
        resourceType: 'AUDIO',
        viewOnlyUrl: '/audio/tallyprime-gst-masters-notebooklm.mp3',
        versionLabel: 'v1.0',
        durationMinutes: 12,
        topicNotes:
          'Audio walkthrough of company creation, HSN/SAC configuration, and GST tax ledger setup in TallyPrime.',
        licenseTier: 'STUDENT_INDIVIDUAL',
        allowOfflineVault: true,
        allowAuthorizedPrint: false,
        maxDevices: 2,
        isActive: true,
        createdAt: hoursFromNow(-60),
        updatedAt: hoursFromNow(-24),
      },
    ];

    const seededStudentPrimary = this.admissions[0]?.studentId;
    const seededStudentSecond = this.admissions[1]?.studentId;
    this.lmsDrmDevices = [
      ...(seededStudentPrimary
        ? [
            {
              id: makeUuid(881),
              studentId: seededStudentPrimary,
              deviceFingerprint: 'ee-dev-saurabh-laptop-vns01',
              deviceLabel: 'Chrome on Windows (Study Laptop)',
              userAgentSummary: 'Chrome 131 / Windows 11',
              registeredAt: hoursFromNow(-96),
              lastSeenAt: hoursFromNow(-2),
              isActive: true,
            },
          ]
        : []),
      ...(seededStudentSecond
        ? [
            {
              id: makeUuid(882),
              studentId: seededStudentSecond,
              deviceFingerprint: 'ee-dev-neha-macbook-01',
              deviceLabel: 'Safari on macOS',
              userAgentSummary: 'Safari 18 / macOS',
              registeredAt: hoursFromNow(-120),
              lastSeenAt: hoursFromNow(-5),
              isActive: true,
            },
            {
              id: makeUuid(883),
              studentId: seededStudentSecond,
              deviceFingerprint: 'ee-dev-neha-android-02',
              deviceLabel: 'Chrome on Android',
              userAgentSummary: 'Chrome Mobile / Android 15',
              registeredAt: hoursFromNow(-48),
              lastSeenAt: hoursFromNow(-1),
              isActive: true,
            },
          ]
        : []),
    ];

    const asnCae1 = makeUuid(841);
    const asnCae2 = makeUuid(842);
    const asnTally1 = makeUuid(843);

    this.lmsAssignments = [
      {
        id: asnCae1,
        assignmentCode: 'ASN-2026-0001',
        courseId: caeId,
        moduleId: modCae1,
        moduleTitle: 'Foundations of Practical Accounting & Voucher Discipline',
        title: 'Month-End Trial Balance & BRS Reconciliation Case Study',
        instructions:
          'Prepare a reconciled summary for the 10 sample vouchers in Module 1, list any timing differences for unpresented cheques, and explain the adjustment entries passed for bank charges.',
        maxMarks: 100,
        passingMarks: 40,
        dueDaysFromEnrolment: 14,
        isPublished: true,
        submissionCount: 1,
        pendingReviewCount: 0,
        createdAt: hoursFromNow(-175),
        updatedAt: hoursFromNow(-80),
      },
      {
        id: asnCae2,
        assignmentCode: 'ASN-2026-0002',
        courseId: caeId,
        moduleId: modCae2,
        moduleTitle: 'GST Compliance, GSTR-1 & ITC Reconciliation Lab',
        title: 'GSTR-2B Mismatch Identification & ITC Summary',
        instructions:
          'Identify the 3 mismatched supplier invoices from the practice sheet, calculate eligible ITC for CGST/SGST/IGST, and state the net cash ledger liability.',
        maxMarks: 50,
        passingMarks: 20,
        dueDaysFromEnrolment: 30,
        isPublished: true,
        submissionCount: 1,
        pendingReviewCount: 1,
        createdAt: hoursFromNow(-140),
        updatedAt: hoursFromNow(-60),
      },
      {
        id: asnTally1,
        assignmentCode: 'ASN-2026-0003',
        courseId: tallyId,
        moduleId: modTally1,
        moduleTitle: 'TallyPrime Company Setup, Inventory & GST Masters',
        title: 'Multi-Godown Sales & Purchase Voucher Practical',
        instructions:
          'Document the stock summary valuation method used and list the exact GST tax ledger balances after recording 5 inter-state and 5 intra-state vouchers.',
        maxMarks: 100,
        passingMarks: 40,
        dueDaysFromEnrolment: 21,
        isPublished: true,
        submissionCount: 0,
        pendingReviewCount: 0,
        createdAt: hoursFromNow(-110),
        updatedAt: hoursFromNow(-45),
      },
    ];

    // Seed progress for Saurabh Pandey (makeUuid(401), enrolled in CAE makeUuid(451))
    this.lmsProgress.set(`${makeUuid(401)}:${lesCae1}`, {
      id: makeUuid(851),
      studentId: makeUuid(401),
      enrollmentId: makeUuid(451),
      courseId: caeId,
      lessonId: lesCae1,
      status: 'COMPLETED',
      watchSeconds: 1680,
      completedAt: hoursFromNow(-28),
      updatedAt: hoursFromNow(-28),
    });
    this.lmsProgress.set(`${makeUuid(401)}:${lesCae2}`, {
      id: makeUuid(852),
      studentId: makeUuid(401),
      enrollmentId: makeUuid(451),
      courseId: caeId,
      lessonId: lesCae2,
      status: 'IN_PROGRESS',
      watchSeconds: 420,
      completedAt: null,
      updatedAt: hoursFromNow(-6),
    });

    this.lmsSubmissions = [
      {
        id: makeUuid(861),
        assignmentId: asnCae1,
        assignmentCode: 'ASN-2026-0001',
        assignmentTitle: 'Month-End Trial Balance & BRS Reconciliation Case Study',
        courseId: caeId,
        courseCode: caeCourse.code ?? 'EE-CRS-01',
        courseTitle: caeCourse.name,
        maxMarks: 100,
        passingMarks: 40,
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        enrollmentId: makeUuid(451),
        enrollmentCode: 'EE-ENR-2026-0106',
        submissionText:
          'Reconciled all 10 trading vouchers. Identified ₹14,500 unpresented cheque issued on 29th and ₹236 bank SMS charges adjusted to Bank Charges A/c. Closing cashbook balance matches bank statement at ₹1,82,450.',
        attachmentRef: 'https://viewer.empowereducare.com/submissions/ee-stu-2026-0201-brs.pdf',
        status: 'GRADED',
        marksAwarded: 92,
        passed: true,
        facultyFeedback:
          'Excellent reconciliation accuracy and clear voucher narration. Keep highlighting GST on bank charges separately.',
        gradedBy: cOwner.id,
        gradedByLabel: cOwner.displayName,
        submittedAt: hoursFromNow(-26),
        gradedAt: hoursFromNow(-18),
        updatedAt: hoursFromNow(-18),
      },
      {
        id: makeUuid(862),
        assignmentId: asnCae2,
        assignmentCode: 'ASN-2026-0002',
        assignmentTitle: 'GSTR-2B Mismatch Identification & ITC Summary',
        courseId: caeId,
        courseCode: caeCourse.code ?? 'EE-CRS-01',
        courseTitle: caeCourse.name,
        maxMarks: 50,
        passingMarks: 20,
        studentId: makeUuid(403),
        studentCode: 'EE-STU-2026-0203',
        studentName: 'Ritesh Kumar',
        enrollmentId: makeUuid(453),
        enrollmentCode: 'EE-ENR-2026-0108',
        submissionText:
          'Flagged 3 invoices missing in GSTR-2B (INV-204, INV-209, INV-217). Eligible ITC totals ₹38,400 (IGST ₹18,000, CGST ₹10,200, SGST ₹10,200). Net cash payment required is ₹11,600.',
        attachmentRef: null,
        status: 'SUBMITTED',
        marksAwarded: null,
        passed: null,
        facultyFeedback: null,
        gradedBy: null,
        gradedByLabel: null,
        submittedAt: hoursFromNow(-5),
        gradedAt: null,
        updatedAt: hoursFromNow(-5),
      },
    ];

    this.seedCoursesAndCms();
    this.seedSection4GovernanceRecords();
  }

  private seedSection4GovernanceRecords(): void {
    const todayIst = getTodayIstDateString();
    this.passwordPolicy = {
      ...DEFAULT_ADMIN_PASSWORD_POLICY,
      mandatoryMfaRoles: [...DEFAULT_ADMIN_PASSWORD_POLICY.mandatoryMfaRoles],
      updatedAt: hoursFromNow(-24),
    };

    this.loginHistory = [
      {
        id: 'login-hist-01',
        email: DEV_PREVIEW_ADMIN_USER.email,
        displayName: DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
        roles: ['OWNER'],
        eventType: 'MFA_VERIFIED',
        outcome: 'success',
        deviceSummary: 'Chrome Desktop · Gorakhpur Campus',
        ipLabel: '103.48.x.x (Masked)',
        occurredAt: hoursFromNow(-1),
      },
      {
        id: 'login-hist-02',
        email: COUNSELORS[1]!.email,
        displayName: COUNSELORS[1]!.displayName ?? COUNSELORS[1]!.email,
        roles: ['ENQUIRY_MANAGER'],
        eventType: 'LOGIN_SUCCESS',
        outcome: 'success',
        deviceSummary: 'Edge Desktop · Admissions Desk',
        ipLabel: '103.48.x.x (Masked)',
        occurredAt: hoursFromNow(-4),
      },
      {
        id: 'login-hist-03',
        email: COUNSELORS[2]!.email,
        displayName: COUNSELORS[2]!.displayName ?? COUNSELORS[2]!.email,
        roles: ['ENQUIRY_MANAGER'],
        eventType: 'LOGIN_FAILED',
        outcome: 'failure',
        deviceSummary: 'Chrome Mobile · Unknown Wi-Fi',
        ipLabel: '49.36.x.x (Masked)',
        occurredAt: hoursFromNow(-19),
      },
    ];

    const firstPlan = this.feePlans.find((p) => p.balanceDueInr > 0) ?? this.feePlans[0];
    const secondPlan = this.feePlans.find((p) => p.id !== firstPlan?.id) ?? firstPlan;
    this.paymentLinks = firstPlan
      ? [
          {
            id: 'paylink-101',
            linkCode: 'EE-PAY-2026-0101',
            studentId: firstPlan.studentId,
            studentCode: firstPlan.studentCode,
            studentName: firstPlan.studentName,
            feePlanId: firstPlan.id,
            courseTitle: firstPlan.courseTitle,
            amountInr: Math.min(2500, Math.max(500, firstPlan.balanceDueInr || 1500)),
            installmentLabel: 'Installment #2 Online Link',
            discountOrScholarshipNote: null,
            status: 'ACTIVE',
            createdAt: hoursFromNow(-6),
            expiresAt: hoursFromNow(48),
            redeemedAt: null,
            receiptNumber: null,
            createdBy: DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
          },
          ...(secondPlan
            ? [
                {
                  id: 'paylink-102',
                  linkCode: 'EE-PAY-2026-0102',
                  studentId: secondPlan.studentId,
                  studentCode: secondPlan.studentCode,
                  studentName: secondPlan.studentName,
                  feePlanId: secondPlan.id,
                  courseTitle: secondPlan.courseTitle,
                  amountInr: 1500,
                  installmentLabel: 'Prior Due Reminder Link',
                  discountOrScholarshipNote: 'Early settlement reminder',
                  status: 'EXPIRED' as const,
                  createdAt: hoursFromNow(-96),
                  expiresAt: hoursFromNow(-24),
                  redeemedAt: null,
                  receiptNumber: null,
                  createdBy: DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
                },
              ]
            : []),
        ]
      : [];

    this.courseTransfers = [];

    const firstAdm = this.admissions[0];
    const secondAdm = this.admissions[1] ?? firstAdm;
    this.studentSupportNotes = firstAdm
      ? [
          {
            id: 'sup-note-301',
            studentId: firstAdm.studentId,
            studentCode: firstAdm.studentCode,
            studentName: firstAdm.studentName,
            category: 'ACADEMIC',
            subject: 'Requested extra GST practical lab slot',
            message:
              'Student requested an additional weekend TallyPrime GSTR-2B reconciliation practice slot before Module 3 MCQ.',
            priority: 'MEDIUM',
            status: 'IN_PROGRESS',
            assignedTo: COUNSELORS[1]!.displayName ?? COUNSELORS[1]!.email,
            resolutionNote: 'Scheduled for Saturday 11:00 AM Lab 1.',
            createdAt: hoursFromNow(-18),
            updatedAt: hoursFromNow(-6),
          },
          ...(secondAdm
            ? [
                {
                  id: 'sup-note-302',
                  studentId: secondAdm.studentId,
                  studentCode: secondAdm.studentCode,
                  studentName: secondAdm.studentName,
                  category: 'FEES' as const,
                  subject: 'Installment receipt copy requested',
                  message:
                    'Student requested digital fee receipt copy for parent verification.',
                  priority: 'LOW' as const,
                  status: 'OPEN' as const,
                  assignedTo: COUNSELORS[2]!.displayName ?? COUNSELORS[2]!.email,
                  resolutionNote: null,
                  createdAt: hoursFromNow(-5),
                  updatedAt: hoursFromNow(-5),
                },
              ]
            : []),
        ]
      : [];

    const facultyStaff = this.hrStaffProfiles.filter(
      (s) => s.department === 'ACADEMICS_FACULTY'
    );
    this.facultyAttendanceRecords = facultyStaff.slice(0, 3).map((staff, idx) => ({
      id: `fac-att-${idx + 1}`,
      date: todayIst,
      staffId: staff.id,
      staffCode: staff.staffCode,
      staffName: staff.fullName,
      department: staff.department,
      batchCode: this.batches[idx]?.batchCode ?? null,
      classroomName: this.batches[idx]?.classroomLabel ?? 'Lab 1 — Gorakhpur',
      status: idx === 2 ? 'LATE' : 'PRESENT',
      remarks: idx === 2 ? 'Arrived 10 mins after morning assembly.' : 'On-time lab session.',
      markedBy: DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
      updatedAt: hoursFromNow(-2),
    }));
  }

  private seedCoursesAndCms(): void {
    this.courseCategories = [
      {
        id: 'cat-accounting',
        slug: 'accounting-taxation',
        label: 'Accounting & Taxation',
        description: 'Financial accounting, TallyPrime, GST, and TDS programs.',
        displayOrder: 1,
        isApproved: true,
        courseCount: 8,
        createdAt: hoursFromNow(-200),
        updatedAt: hoursFromNow(-24),
      },
      {
        id: 'cat-office',
        slug: 'excel-office',
        label: 'Excel & Office Productivity',
        description: 'Spreadsheet analytics and workplace productivity courses.',
        displayOrder: 2,
        isApproved: true,
        courseCount: 5,
        createdAt: hoursFromNow(-200),
        updatedAt: hoursFromNow(-24),
      },
      {
        id: 'cat-career',
        slug: 'career-leadership',
        label: 'Career Growth & Management',
        description: 'HR, Sales Management, Personality Development, and Career Yatra.',
        displayOrder: 3,
        isApproved: true,
        courseCount: 4,
        createdAt: hoursFromNow(-200),
        updatedAt: hoursFromNow(-24),
      },
      {
        id: 'cat-digital',
        slug: 'digital-foundations',
        label: 'Digital & Spoken English',
        description: 'Foundational computer skills, CCC, Spoken English, and Digital Detox.',
        displayOrder: 4,
        isApproved: true,
        courseCount: 3,
        createdAt: hoursFromNow(-200),
        updatedAt: hoursFromNow(-24),
      },
    ];

    this.mediaAssets = [
      {
        id: 'media-ee-logo-512',
        courseId: null,
        moduleNumber: null,
        assetRole: 'thumbnail',
        fileName: 'Logo 512x 512.png',
        mimeType: 'image/png',
        fileSizeBytes: 184320,
        storageProvider: 'local_public_assets',
        storageObjectKey: '/images/empower-educare-logo.png',
        publicUrl: '/images/empower-educare-logo.png',
        accessClassification: 'public_marketing',
        altText: 'Official Empower Educare Emblem Logo',
        uploadedByUserId: DEV_PREVIEW_ADMIN_USER.id,
        createdAt: hoursFromNow(-120),
      },
      {
        id: 'media-ee-founder-portrait',
        courseId: null,
        moduleNumber: null,
        assetRole: 'gallery',
        fileName: 'founder-portrait.png',
        mimeType: 'image/png',
        fileSizeBytes: 245760,
        storageProvider: 'local_public_assets',
        storageObjectKey: '/assets/aistudio/Polished_Corporate_Headshot_Portrait_36985690.png',
        publicUrl: '/assets/aistudio/Polished_Corporate_Headshot_Portrait_36985690.png',
        accessClassification: 'public_marketing',
        altText: 'Shashank Shekhar Pandey — Founder & Director, Empower Educare',
        uploadedByUserId: DEV_PREVIEW_ADMIN_USER.id,
        createdAt: hoursFromNow(-100),
      },
    ];

    const seedCmsPages: AdminCmsPageSummary[] = [
      {
        id: 'cms-home',
        slug: 'homepage',
        title: 'Homepage',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Established 2003 in Nichibagh, Varanasi · Education, Technology & Skill Development',
          heroTitle: 'Empowering Education. Building Careers.',
          heroSubtitle: 'Job-ready accounting, TallyPrime, Excel analytics, and AI-powered career training.',
          primaryCtaLabel: 'Explore Courses',
          primaryCtaPath: '/courses',
          secondaryCtaLabel: 'Admission Enquiry →',
          secondaryCtaPath: '/admissions',
          bannerNotice: null,
          seoTitle: 'Empower Educare — Accounting & Career Training',
          seoDescription: 'Official Empower Educare course catalogue and admissions desk.',
          sections: [
            {
              sectionKey: 'brand-pillars',
              heading: 'Why Learners Choose Empower Educare',
              subheading: 'Over two decades of practical skill development since 2003.',
              body: 'Structured digital learning via our Android App and Web Portal paired with optional Varanasi classroom guidance.',
              ctaLabel: 'Explore All 20 Courses',
              ctaPath: '/courses',
              visible: true,
              items: [
                { title: '4.7★ Verified Google Reviews', detail: 'Trusted by students and professionals across India.', badge: 'Verified' },
                { title: 'QR-Verifiable Certificates', detail: 'Issued after meeting 33% passing criteria and fee clearance.', badge: 'Authentic' },
              ],
            },
          ],
        },
        publishedContent: null,
      },
      {
        id: 'cms-about',
        slug: 'about',
        title: 'About Empower Educare',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Empower Educare India Pvt. Ltd. · Varanasi',
          heroTitle: 'Practical Career Transformation Since 2003',
          heroSubtitle: 'Bridging academic concepts with real-world GST, accounting, Excel, and AI workplace proficiency.',
          primaryCtaLabel: 'View Courses',
          primaryCtaPath: '/courses',
          secondaryCtaLabel: 'Contact Desk',
          secondaryCtaPath: '/contact',
          bannerNotice: null,
          seoTitle: 'About Empower Educare India Pvt. Ltd.',
          seoDescription: 'Learn about Empower Educare established in 2003 in Nichibagh, Varanasi.',
          sections: [],
        },
        publishedContent: null,
      },
      {
        id: 'cms-founder',
        slug: 'founder',
        title: 'Founder & Leadership',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Leadership & Academic Governance',
          heroTitle: 'Guided by Industry Practitioners',
          heroSubtitle: 'Founded in Varanasi with a mission to deliver affordable, practical, employment-focused computer education.',
          primaryCtaLabel: 'Book Career Assessment',
          primaryCtaPath: '/courses',
          secondaryCtaLabel: null,
          secondaryCtaPath: null,
          bannerNotice: null,
          seoTitle: 'Founder & Leadership — Empower Educare',
          seoDescription: 'Meet the leadership guiding Empower Educare since 2003.',
          sections: [],
        },
        publishedContent: null,
      },
      {
        id: 'cms-contact',
        slug: 'contact',
        title: 'Contact & Varanasi Campus',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Nichibagh, Varanasi · Admissions & Student Support',
          heroTitle: 'Connect With Empower Educare',
          heroSubtitle: 'Reach our Varanasi campus or online student counseling desk on +91 8081211830.',
          primaryCtaLabel: 'WhatsApp Helpline',
          primaryCtaPath: 'https://wa.me/918081211830',
          secondaryCtaLabel: 'Submit Enquiry',
          secondaryCtaPath: '/admissions',
          bannerNotice: null,
          seoTitle: 'Contact Empower Educare Varanasi',
          seoDescription: 'Campus address, verified WhatsApp helplines, and counseling hours.',
          sections: [],
        },
        publishedContent: null,
      },
      {
        id: 'cms-global',
        slug: 'global',
        title: 'Banners, Promos & Global Announcements',
        contentBlockGroup: 'Banners & Promotional Sections',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        scheduledPublishAt: null,
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Empower Educare India Pvt. Ltd. · Varanasi Since 2003',
          heroTitle: 'Admissions Open for 2026 Batches',
          heroSubtitle: 'Online App + Optional Classroom Labs at Nichibagh, Varanasi with separated fee transparency.',
          primaryCtaLabel: 'Apply Now',
          primaryCtaPath: '/admissions',
          secondaryCtaLabel: 'AI Career Counselor',
          secondaryCtaPath: '/career-counselor',
          bannerNotice: null,
          seoTitle: 'Empower Educare — Accounting, Computer & Skill Education Since 2003',
          seoDescription: 'Established in 2003 in Varanasi. Job-ready accounting, TallyPrime, Excel, computer concepts, and AI-powered career programs.',
          sections: [
            {
              sectionKey: 'promo-scholarship',
              heading: 'Merit Scholarship & Free Career Assessment',
              subheading: 'Evaluate your readiness before choosing a track.',
              body: 'Attempt our free online readiness quiz or connect with our Varanasi counseling desk on WhatsApp (+91 80812 11830).',
              ctaLabel: 'Open E-Learning Hub',
              ctaPath: '/e-learning',
              visible: true,
              items: [],
            },
          ],
        },
        publishedContent: null,
      },
      {
        id: 'cms-courses-hub',
        slug: 'courses-hub',
        title: 'Courses Catalogue & Fee Separation Block',
        contentBlockGroup: 'Courses',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        scheduledPublishAt: null,
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Central Course Master · 20 Official Programs',
          heroTitle: 'Official Empower Educare Course Catalogue',
          heroSubtitle: 'Transparent separation of Online Course Fees and Optional Varanasi Classroom Training across all 20 official courses.',
          primaryCtaLabel: 'Compare Courses',
          primaryCtaPath: '/career-counselor',
          secondaryCtaLabel: 'Admission Enquiry',
          secondaryCtaPath: '/admissions',
          bannerNotice: null,
          seoTitle: 'All 20 Official Courses — Empower Educare (Est. 2003)',
          seoDescription: 'Explore all 20 official Empower Educare accounting, TallyPrime, Excel, CCC, and career programs with separated fees.',
          sections: [],
        },
        publishedContent: null,
      },
      {
        id: 'cms-testimonials',
        slug: 'testimonials',
        title: 'Student Testimonials & Google Reviews',
        contentBlockGroup: 'Testimonials',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        scheduledPublishAt: null,
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Verified Student Feedback · 4.7★ Google Rating',
          heroTitle: 'What Our Students & Parents Say',
          heroSubtitle: 'Authentic reviews from Varanasi classroom learners and pan-India online students since 2003.',
          primaryCtaLabel: 'Explore Courses',
          primaryCtaPath: '/courses',
          secondaryCtaLabel: 'Admission Enquiry',
          secondaryCtaPath: '/admissions',
          bannerNotice: null,
          seoTitle: 'Student Reviews & Testimonials — Empower Educare',
          seoDescription: 'Read verified student testimonials and 4.7★ Google feedback for Empower Educare Varanasi.',
          sections: [
            {
              sectionKey: 'featured-testimonials',
              heading: 'Verified Learner Experiences',
              subheading: 'Practical lab mentorship and clear syllabus guidance.',
              body: 'Learners highlight step-by-step TallyPrime GST vouchers, Excel formula drills, and transparent fee terms.',
              ctaLabel: 'Start Career Assessment',
              ctaPath: '/career-counselor',
              visible: true,
              items: [
                {
                  title: 'Rohit Kumar Gupta · TallyPrime Ultimate',
                  detail: 'Mastered GSTR-2B reconciliation and voucher finalization through practical lab exercises.',
                  badge: 'Verified Student',
                },
                {
                  title: 'Shalini Jaiswal · AI-Powered ADFA',
                  detail: 'Built automated Excel MIS dashboards and monthly TDS schedules during practical sessions.',
                  badge: 'Verified Student',
                },
              ],
            },
          ],
        },
        publishedContent: null,
      },
      {
        id: 'cms-success-stories',
        slug: 'success-stories',
        title: 'Alumni Success Stories & Career Journeys',
        contentBlockGroup: 'Success Stories',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        scheduledPublishAt: null,
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Alumni Journeys · IFAP (2003) & Empower Educare',
          heroTitle: 'Practical Skills in Action',
          heroSubtitle: 'Real progression stories from students applying TallyPrime, Excel, and accounting skills in regional businesses.',
          primaryCtaLabel: 'Jobs & Placements',
          primaryCtaPath: '/jobs',
          secondaryCtaLabel: 'Verify Certificate',
          secondaryCtaPath: '/verify',
          bannerNotice: null,
          seoTitle: 'Alumni Success Stories & Career Readiness — Empower Educare',
          seoDescription: 'Explore career journeys of Empower Educare and legacy IFAP Institute alumni across accounting and MIS roles.',
          sections: [],
        },
        publishedContent: null,
      },
      {
        id: 'cms-announcements',
        slug: 'announcements',
        title: 'News, Batch Updates & Official Notices',
        contentBlockGroup: 'News & Announcements',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        scheduledPublishAt: null,
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Official Bulletin · Varanasi Campus & Online Division',
          heroTitle: 'Latest Batch Schedules, Exams & Notices',
          heroSubtitle: 'Stay updated with new batch dates, scholarship tests, practical exams, and book editions.',
          primaryCtaLabel: 'View All Updates',
          primaryCtaPath: '/updates',
          secondaryCtaLabel: 'Apply for Admission',
          secondaryCtaPath: '/admissions',
          bannerNotice: null,
          seoTitle: 'Latest Notices, Batch Dates & Announcements — Empower Educare',
          seoDescription: 'Official academic announcements, upcoming batches, and examination notices from Empower Educare.',
          sections: [],
        },
        publishedContent: null,
      },
      {
        id: 'cms-faqs',
        slug: 'faqs',
        title: 'Institutional & Course FAQs',
        contentBlockGroup: 'FAQs',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        scheduledPublishAt: null,
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Transparent Academic & Fee Policy FAQs',
          heroTitle: 'Frequently Asked Questions',
          heroSubtitle: 'Clear answers on Online vs Optional Classroom fee separation, legacy IFAP certificates, and digital access.',
          primaryCtaLabel: 'Read Policies',
          primaryCtaPath: '/policies',
          secondaryCtaLabel: 'Contact Support',
          secondaryCtaPath: '/contact',
          bannerNotice: null,
          seoTitle: 'Frequently Asked Questions — Empower Educare',
          seoDescription: 'Answers to common questions about fees, online access, optional classroom labs, and certificate verification.',
          sections: [],
        },
        publishedContent: null,
      },
      {
        id: 'cms-seo-meta',
        slug: 'seo-meta',
        title: 'Global SEO Meta & Social Card Defaults',
        contentBlockGroup: 'SEO Meta',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        scheduledPublishAt: null,
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Technical SEO & Open Graph Defaults',
          heroTitle: 'Empower Educare – Accounting, Computer & Skill Education Since 2003',
          heroSubtitle: 'Centralized site-wide title, Open Graph description, and canonical metadata defaults.',
          primaryCtaLabel: 'Open Technical SEO',
          primaryCtaPath: '/admin/cms',
          secondaryCtaLabel: null,
          secondaryCtaPath: null,
          bannerNotice: null,
          seoTitle: 'Empower Educare – Accounting, Computer & Skill Education Since 2003',
          seoDescription: 'Established in 2003 in Varanasi. Explore 20 official accounting, TallyPrime, Excel, computer education, and career programs.',
          sections: [],
        },
        publishedContent: null,
      },
      {
        id: 'cms-policies',
        slug: 'policies',
        title: 'Policies, Legal & Fee Separation',
        contentBlockGroup: 'Policies',
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: hoursFromNow(-48),
        scheduledPublishAt: null,
        updatedAt: hoursFromNow(-12),
        draftContent: {
          heroEyebrow: 'Governance & Learner Protection',
          heroTitle: 'Official Privacy, Fee Separation & Legacy Preservation Policies',
          heroSubtitle: 'Clear commitments on separated Online vs Classroom fees, read-only study materials, and legacy IFAP record protection.',
          primaryCtaLabel: 'Verify Certificate',
          primaryCtaPath: '/verify',
          secondaryCtaLabel: 'Contact Office',
          secondaryCtaPath: '/contact',
          bannerNotice: null,
          seoTitle: 'Legal, Privacy & Fee Separation Policies — Empower Educare',
          seoDescription: 'Official privacy, terms, fee separation, and legacy certificate preservation commitments of Empower Educare.',
          sections: [],
        },
        publishedContent: null,
      },
    ];

    for (const page of seedCmsPages) {
      const withPublished: AdminCmsPageSummary = {
        ...page,
        publishedContent: JSON.parse(JSON.stringify(page.draftContent)) as CmsPageContent,
      };
      this.cmsPagesMap.set(page.id, withPublished);
      this.cmsPageVersionsMap.set(page.id, [
        {
          id: `cms-ver-${page.id}-1`,
          pageId: page.id,
          versionNumber: 1,
          status: 'published',
          changeSummary: 'Initial verified Master Blueprint CMS snapshot',
          contentSnapshot: JSON.parse(JSON.stringify(withPublished.draftContent)) as CmsPageContent,
          createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
          createdAt: page.publishedAt ?? hoursFromNow(-48),
          publishedAt: page.publishedAt,
        },
      ]);
    }
  }

  private toLeadDto(lead: InternalLead): CrmLeadDto {
    const { followUps: _f, statusHistory: _h, ...dto } = lead;
    return {
      ...dto,
      temperature: lead.temperature ?? deriveDefaultLeadTemperature(lead.priority),
      nextAction: lead.nextAction ?? null,
      remarks: lead.remarks ?? null,
    };
  }

  getOverview(): AdminOverviewResponse {
    const activeSessionsCount = this.adminSessions.filter(
      (s) => s.status === 'active'
    ).length;
    const securityEvents = this.adminAuditLogs.filter(
      (ev) =>
        ev.action.startsWith('auth.') ||
        ev.action.startsWith('admin.') ||
        ev.action.startsWith('rbac.')
    );
    const adminActivities = this.adminAuditLogs.filter(
      (ev) => !ev.action.startsWith('auth.')
    );
    return {
      counts: {
        totalAdmins: this.adminUsers.length,
        activeAdmins: this.adminUsers.filter((u) => u.status === 'active').length,
        pendingAdmins: this.adminUsers.filter((u) => u.status === 'pending').length,
        suspendedAdmins: this.adminUsers.filter((u) => u.status === 'suspended').length,
        disabledAdmins: this.adminUsers.filter((u) => u.status === 'disabled').length,
        availableRoles: this.adminRoles.length,
        activeSessions: activeSessionsCount,
      },
      access: {
        canViewAdmins: true,
        canManageAdmins: true,
        canViewRoles: true,
        canManageRoles: true,
        canViewAudit: true,
      },
      recentSecurityEvents: securityEvents.slice(0, 8),
      recentAdminActivities: adminActivities.slice(0, 8),
    };
  }

  getCourseOverview(): {
    readonly metrics: CourseOverviewMetrics;
    readonly storageStatus: MediaStorageStatus;
  } {
    const allCourses = this.listCourses({ page: 1, pageSize: 500 }).items;
    const cmsPages = Array.from(this.cmsPagesMap.values());
    return {
      metrics: {
        totalCourses: allCourses.length,
        publishedCourses: allCourses.filter((c) => c.status === 'published').length,
        draftCourses: allCourses.filter((c) => c.status === 'draft').length,
        unpublishedCourses: allCourses.filter((c) => c.status === 'unpublished').length,
        archivedCourses: allCourses.filter((c) => c.status === 'archived').length,
        discontinuedCourses: allCourses.filter((c) => c.status === 'discontinued').length,
        verifiedCourses: allCourses.filter((c) => c.contentCompleteness === 'owner_verified').length,
        incompleteCourses: allCourses.filter((c) => c.contentCompleteness !== 'owner_verified').length,
        categoriesCount: this.courseCategories.length,
        mediaAssetsCount: this.mediaAssets.length,
        cmsPagesTotal: cmsPages.length,
        cmsPagesPublished: cmsPages.filter((p) => p.status === 'published').length,
      },
      storageStatus: {
        configured: false,
        provider: 'unconfigured',
        bucketName: null,
        directUploadAvailable: false,
        signedReadUrlAvailable: false,
        policyNote: 'Development Preview Mode — object storage bucket not connected.',
      },
    };
  }

  private ensureCourseInitialVersion(detail: AdminCourseDetail): void {
    const existing = this.courseVersionsMap.get(detail.id);
    if (existing && existing.length > 0) return;
    const v1: AdminCourseVersionDetail = {
      id: `ver-${detail.id}-1`,
      courseId: detail.id,
      versionNumber: 1,
      status: detail.status,
      changeSummary: 'Initial verified Master Course snapshot',
      createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
      createdByEmail: DEV_PREVIEW_ADMIN_USER.email,
      createdAt: detail.createdAt,
      publishedAt: detail.publishedAt,
      snapshot: JSON.parse(
        JSON.stringify(detail.publishedData ?? detail.draftData)
      ) as CourseStructuredContent,
    };
    this.courseVersionsMap.set(detail.id, [v1]);
  }

  private appendCourseVersionSnapshot(
    detail: AdminCourseDetail,
    status: CourseStatus,
    changeSummary: string,
    publishedAt: string | null
  ): void {
    this.ensureCourseInitialVersion(detail);
    const list = this.courseVersionsMap.get(detail.id) ?? [];
    const nextVersionNumber =
      status === 'published' ? detail.draftVersionNumber : detail.draftVersionNumber;
    const entry: AdminCourseVersionDetail = {
      id: `ver-${this.nextId().slice(-6)}`,
      courseId: detail.id,
      versionNumber: nextVersionNumber,
      status,
      changeSummary: changeSummary.trim() || 'Updated course snapshot',
      createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
      createdByEmail: DEV_PREVIEW_ADMIN_USER.email,
      createdAt: new Date().toISOString(),
      publishedAt,
      snapshot: JSON.parse(JSON.stringify(detail.draftData)) as CourseStructuredContent,
    };
    this.courseVersionsMap.set(detail.id, [entry, ...list]);
  }

  private buildAdminCourseDetailFromMaster(
    courseId: string
  ): AdminCourseDetail {
    const existing = this.courseDetailsMap.get(courseId);
    if (existing) {
      this.ensureCourseInitialVersion(existing);
      return existing;
    }

    const courses = listPublicCourses();
    const index = courses.findIndex(
      (c) => c.id === courseId || c.slug === courseId
    );
    if (index === -1 && this.courseDetailsMap.size > 0) {
      for (const item of this.courseDetailsMap.values()) {
        if (item.id === courseId || item.slug === courseId) {
          this.ensureCourseInitialVersion(item);
          return item;
        }
      }
    }
    const c = index >= 0 ? courses[index] : courses[0];
    const courseCode =
      c.code ?? `EE-CRS-${String(Math.max(1, index + 1)).padStart(2, '0')}`;
    const publishedAt = hoursFromNow(-120);
    const updatedAt = hoursFromNow(-24);

    const structured: CourseStructuredContent = {
      courseCode,
      eduOsCourseId: c.eduOsCourseId,
      internalCode: c.code,
      name: c.name,
      fullForm: c.fullForm,
      slug: c.slug,
      legacySlugs: [...c.legacySlugs],
      courseType: null,
      categoryId: c.category?.id ?? null,
      categoryLabel: c.category?.label ?? null,
      level: c.level,
      aiPowered: c.aiPowered,
      featured: c.featured === true,
      displayOrder: c.catalogOrder,
      tagline: c.tagline,
      shortDescription: c.shortDescription,
      fullDescription: c.fullDescription,
      hasFreePreview: c.hasFreePreview ?? true,
      hasEbooksPdfs:
        c.hasEbooksPdfs ??
        (c.learningPackage.ebooksReadOnly === true ||
          (typeof c.learningPackage.ebooksReadOnly === 'string' &&
            c.learningPackage.ebooksReadOnly.trim().length > 0 &&
            !/not included/i.test(c.learningPackage.ebooksReadOnly))),
      hasRecordedVideos:
        c.hasRecordedVideos ??
        (c.learningPackage.recordedVideos === true ||
          (typeof c.learningPackage.recordedVideos === 'string' &&
            c.learningPackage.recordedVideos.trim().length > 0 &&
            !/not included/i.test(c.learningPackage.recordedVideos))),
      freePreviewTitle: c.freePreviewTitle ?? null,
      freePreviewContent: c.freePreviewContent ?? null,
      bannerImageUrl: c.bannerImageUrl ?? null,
      overviewYoutubeUrl: c.overviewYoutubeUrl ?? c.promoVideoUrl ?? c.youtubePreviewUrl ?? null,
      promoVideoUrl: c.promoVideoUrl ?? c.overviewYoutubeUrl ?? c.youtubePreviewUrl ?? null,
      youtubePreviewUrl: c.youtubePreviewUrl ?? c.overviewYoutubeUrl ?? c.promoVideoUrl ?? null,
      studentGuideYoutubeUrl: c.studentGuideYoutubeUrl ?? c.studentGuideVideoUrl ?? null,
      studentGuideVideoUrl: c.studentGuideVideoUrl ?? c.studentGuideYoutubeUrl ?? null,
      highlights: [],
      academic: {
        durationMonths: c.academic.durationMonths,
        durationLabel: c.academic.durationLabel,
        moduleCount: c.academic.moduleCount,
        modules: c.academic.modules.map((m) => ({ ...m })),
        practicalTraining: [...c.academic.practicalTraining],
        projects: [...c.academic.projects],
        aiIntegrationSummary: [...c.academic.aiIntegrationSummary],
        finalCapstone: c.academic.finalCapstone,
        learningOutcomes: [...c.academic.learningOutcomes],
      },
      commercial: {
        pricingType: (c.commercial.onlineCourseFeeInr !== null
          ? 'paid'
          : 'enquiry_only') as 'paid' | 'free' | 'enquiry_only',
        currency: 'INR' as const,
        onlineCourseFeeInr: c.commercial.onlineCourseFeeInr,
        listFeeInr: null,
        promotionalFeeInr: null,
        discountLabel: null,
        discountValidFrom: null,
        discountValidUntil: null,
        effectiveFrom: null,
        installmentNote: null,
        existingStudentProtectionNote:
          'Existing enrolled students remain protected under their original fee schedule.',
        optionalClassroom: c.commercial.optionalClassroom
          ? { ...c.commercial.optionalClassroom }
          : null,
        paymentTerms: c.commercial.paymentTerms,
      },
      digitalAccess: { ...c.digitalAccess },
      learningPackage: {
        ...c.learningPackage,
        recordedVideos:
          typeof c.learningPackage.recordedVideos === 'boolean'
            ? c.learningPackage.recordedVideos
            : c.learningPackage.recordedVideos
              ? !/not included/i.test(c.learningPackage.recordedVideos)
              : null,
        ebooksReadOnly:
          typeof c.learningPackage.ebooksReadOnly === 'boolean'
            ? c.learningPackage.ebooksReadOnly
            : c.learningPackage.ebooksReadOnly
              ? !/not included/i.test(c.learningPackage.ebooksReadOnly)
              : null,
        pptsReadOnly:
          typeof c.learningPackage.pptsReadOnly === 'boolean'
            ? c.learningPackage.pptsReadOnly
            : c.learningPackage.pptsReadOnly
              ? !/not included/i.test(c.learningPackage.pptsReadOnly)
              : null,
        assignments:
          typeof c.learningPackage.assignments === 'boolean'
            ? c.learningPackage.assignments
            : c.learningPackage.assignments
              ? !/not included/i.test(c.learningPackage.assignments)
              : null,
        learningMethodology: [...c.learningPackage.learningMethodology],
        certificationRequirements: [...c.learningPackage.certificationRequirements],
        studyMaterialPolicy: { ...c.learningPackage.studyMaterialPolicy },
      },
      policies: { ...c.policies },
      career: {
        ...c.career,
        targetAudience: [...c.career.targetAudience],
        potentialCareerRoles: [...c.career.potentialCareerRoles],
        careerPreparation: [...c.career.careerPreparation],
      },
      faqs: c.faqs.map((f) => ({ ...f })),
      media: {
        thumbnailMediaId: null,
        bannerMediaId: null,
        galleryMediaIds: [],
        promoVideoUrl: c.promoVideoUrl ?? c.youtubePreviewUrl ?? null,
        bannerImageUrl: c.bannerImageUrl ?? null,
        studentGuideVideoUrl: c.studentGuideVideoUrl ?? null,
      },
      seo: {
        title: c.seo.title,
        description: c.seo.description,
        canonicalUrl: `/courses/${c.slug}`,
        ogImageUrl: null,
      },
      verification: {
        syllabusSourceStatus: c.verification.syllabusSourceStatus,
        feeVerificationStatus: c.verification.feeVerificationStatus,
        durationVerificationStatus: c.verification.durationVerificationStatus,
        contentApprovalStatus: c.verification.contentApprovalStatus,
        publicationMode: c.verification.publicationStatus,
        sourceReference: c.verification.sourceReference,
        lastUpdated: c.verification.lastUpdated,
      },
    };

    const detail: AdminCourseDetail = {
      id: c.id,
      courseCode,
      slug: c.slug,
      name: c.name,
      fullForm: c.fullForm,
      categoryId: c.category?.id ?? null,
      categoryLabel: c.category?.label ?? null,
      level: c.level,
      aiPowered: c.aiPowered,
      featured: c.featured === true,
      displayOrder: c.catalogOrder,
      status: 'published',
      contentCompleteness:
        c.commercial.onlineCourseFeeInr !== null
          ? 'owner_verified'
          : 'pending_owner_input',
      pricingType:
        c.commercial.onlineCourseFeeInr !== null ? 'paid' : 'enquiry_only',
      onlineCourseFeeInr: c.commercial.onlineCourseFeeInr,
      optionalClassroomTotalInr:
        c.commercial.optionalClassroom?.totalClassroomFeeInr ?? null,
      durationMonths: c.academic.durationMonths,
      moduleCount: c.academic.moduleCount,
      draftVersionNumber: 1,
      publishedVersionNumber: 1,
      hasUnpublishedDraftChanges: false,
      lockVersion: 1,
      publishedAt,
      updatedAt,
      eduOsCourseId: c.eduOsCourseId,
      legacySlugs: [...c.legacySlugs],
      slugAliases: [],
      courseType: null,
      draftData: structured,
      publishedData: structured,
      archivedAt: null,
      createdAt: publishedAt,
    };

    this.courseDetailsMap.set(detail.id, detail);
    this.ensureCourseInitialVersion(detail);
    return detail;
  }

  getCourseDetail(courseId: string): AdminCourseDetail {
    return this.buildAdminCourseDetailFromMaster(courseId);
  }

  createCourse(payload: {
    courseCode: string;
    name: string;
    fullForm?: string | null;
    slug: string;
    courseType?: string | null;
    categoryId?: string | null;
    level?: string | null;
    aiPowered?: boolean | null;
    featured?: boolean;
    displayOrder?: number;
    tagline?: string | null;
    shortDescription?: string | null;
    fullDescription?: string | null;
    hasFreePreview?: boolean;
    hasEbooksPdfs?: boolean;
    hasRecordedVideos?: boolean;
    freePreviewTitle?: string | null;
    freePreviewContent?: string | null;
    bannerImageUrl?: string | null;
    overviewYoutubeUrl?: string | null;
    promoVideoUrl?: string | null;
    youtubePreviewUrl?: string | null;
    studentGuideYoutubeUrl?: string | null;
    studentGuideVideoUrl?: string | null;
  }): AdminCourseDetail {
    const cleanCode = payload.courseCode.trim().toUpperCase();
    const cleanSlug = payload.slug.trim().toLowerCase();
    const cleanName = payload.name.trim();
    if (!cleanCode || !cleanSlug || !cleanName) {
      throw new Error('Course code, slug, and course name are required.');
    }
    const existingAll = this.listCourses({ page: 1, pageSize: 500 }).items;
    if (existingAll.some((c) => c.courseCode.toUpperCase() === cleanCode)) {
      throw new Error(`Course code ${cleanCode} already exists.`);
    }
    if (existingAll.some((c) => c.slug.toLowerCase() === cleanSlug)) {
      throw new Error(`Course slug /courses/${cleanSlug} already exists.`);
    }

    const bannerCheck = validateCourseBannerImageUrl(payload.bannerImageUrl ?? null);
    if (!bannerCheck.valid) {
      throw new Error(bannerCheck.error ?? 'Invalid banner image URL.');
    }

    const rawYoutube =
      payload.overviewYoutubeUrl ?? payload.promoVideoUrl ?? payload.youtubePreviewUrl ?? null;
    let nextYoutubeUrl: string | null = null;
    if (rawYoutube && rawYoutube.trim()) {
      const parsed = parseYouTubePreviewUrl(rawYoutube.trim());
      if (!parsed.valid || !parsed.watchUrl) {
        throw new Error(parsed.error ?? 'Enter a valid HTTPS YouTube preview URL.');
      }
      nextYoutubeUrl = parsed.watchUrl;
    }

    const rawGuide = payload.studentGuideYoutubeUrl ?? payload.studentGuideVideoUrl ?? null;
    let nextGuideUrl: string | null = null;
    if (rawGuide && rawGuide.trim()) {
      const parsedGuide = parseYouTubePreviewUrl(rawGuide.trim());
      if (!parsedGuide.valid || !parsedGuide.watchUrl) {
        throw new Error(
          parsedGuide.error ?? 'Enter a valid HTTPS YouTube URL for Student Learning Guide.'
        );
      }
      nextGuideUrl = parsedGuide.watchUrl;
    }

    const matchedCategory = payload.categoryId
      ? this.courseCategories.find((cat) => cat.id === payload.categoryId)
      : null;
    const nowIso = new Date().toISOString();
    const newId = `EE-CUSTOM-${this.nextId().slice(-6)}`;

    const structured: CourseStructuredContent = {
      courseCode: cleanCode,
      eduOsCourseId: null,
      internalCode: cleanCode,
      name: cleanName,
      fullForm: payload.fullForm?.trim() || null,
      slug: cleanSlug,
      legacySlugs: [],
      courseType: payload.courseType?.trim() || null,
      categoryId: matchedCategory?.id ?? null,
      categoryLabel: matchedCategory?.label ?? null,
      level: payload.level ?? null,
      aiPowered: payload.aiPowered ?? null,
      featured: payload.featured === true,
      displayOrder: payload.displayOrder ?? existingAll.length + 1,
      tagline: payload.tagline?.trim() || null,
      shortDescription: payload.shortDescription?.trim() || null,
      fullDescription: payload.fullDescription?.trim() || null,
      hasFreePreview: payload.hasFreePreview ?? true,
      hasEbooksPdfs: payload.hasEbooksPdfs ?? true,
      hasRecordedVideos: payload.hasRecordedVideos ?? false,
      freePreviewTitle: payload.freePreviewTitle?.trim() || null,
      freePreviewContent: payload.freePreviewContent?.trim() || null,
      bannerImageUrl: bannerCheck.normalizedUrl,
      overviewYoutubeUrl: nextYoutubeUrl,
      promoVideoUrl: nextYoutubeUrl,
      youtubePreviewUrl: nextYoutubeUrl,
      studentGuideYoutubeUrl: nextGuideUrl,
      studentGuideVideoUrl: nextGuideUrl,
      highlights: [],
      academic: {
        durationMonths: null,
        durationLabel: null,
        moduleCount: 0,
        modules: [],
        practicalTraining: [],
        projects: [],
        aiIntegrationSummary: [],
        finalCapstone: null,
        learningOutcomes: [],
      },
      commercial: {
        pricingType: 'enquiry_only',
        currency: 'INR',
        onlineCourseFeeInr: null,
        listFeeInr: null,
        promotionalFeeInr: null,
        discountLabel: null,
        discountValidFrom: null,
        discountValidUntil: null,
        effectiveFrom: null,
        installmentNote: null,
        existingStudentProtectionNote:
          'Existing enrolled students remain protected under their original fee schedule.',
        optionalClassroom: null,
        paymentTerms: null,
      },
      digitalAccess: {
        totalAccessMonths: null,
        additionalAccessMonths: null,
        accessPlatform: 'Empower Educare Android App & Web Portal',
        androidAppAvailable: true,
        webAccessAvailable: true,
        accessSummaryNote: null,
      },
      learningPackage: {
        learningMethodology: [],
        practicalLearningStructure: null,
        recordedVideos: payload.hasRecordedVideos ?? false,
        ebooksReadOnly: payload.hasEbooksPdfs ?? true,
        pptsReadOnly: true,
        assignments: true,
        assessments: null,
        practicalExercises: null,
        finalPracticalExamination: null,
        certificationRequirements: [],
        certificateEligibility: null,
        studyMaterialPolicy: {
          eligibleEnrolledStudentsOnly: true,
          entitlementAndValidityRestricted: true,
          separateAuthenticatedStudentSystem: true,
          deliveryMode: 'read_only_viewer',
          publicDownloadAllowed: false,
          exposeGoogleDriveMasterLinks: false,
          whiteLabelIncludedForNormalStudents: false,
          whiteLabelRestrictedToAuthorizedB2BPartners: true,
          studentAccessPolicyNote:
            'Study materials remain strictly read-only inside the authenticated student vault.',
          whiteLabelPolicyNote:
            'White-label delivery is restricted to verified B2B franchise partners.',
        },
      },
      policies: {
        digitalAccessValidityPolicy: null,
        additionalAccessPolicy: null,
        classroomTrainingConditions: null,
        supportAndDoubtClearing: null,
        assessmentAndCertificationConditions: null,
        refundOrCancellationPolicy: null,
      },
      career: {
        targetAudience: [],
        eligibility: null,
        potentialCareerRoles: [],
        careerPreparation: [],
        placementDisclaimer: null,
      },
      faqs: [],
      media: {
        thumbnailMediaId: null,
        bannerMediaId: null,
        galleryMediaIds: [],
        promoVideoUrl: nextYoutubeUrl,
        bannerImageUrl: bannerCheck.normalizedUrl,
        studentGuideVideoUrl: nextGuideUrl,
      },
      seo: {
        title: `${cleanName} — Empower Educare`,
        description: payload.shortDescription?.trim() || null,
        canonicalUrl: `/courses/${cleanSlug}`,
        ogImageUrl: null,
      },
      verification: {
        syllabusSourceStatus: 'pending_owner_input',
        feeVerificationStatus: 'pending_owner_input',
        durationVerificationStatus: 'pending_owner_input',
        contentApprovalStatus: 'pending_owner_input',
        publicationMode: 'draft_hidden',
        sourceReference: 'Admin Draft Creation',
        lastUpdated: nowIso.slice(0, 10),
      },
    };

    const created: AdminCourseDetail = {
      id: newId,
      courseCode: cleanCode,
      slug: cleanSlug,
      name: cleanName,
      fullForm: structured.fullForm,
      categoryId: structured.categoryId,
      categoryLabel: structured.categoryLabel,
      level: structured.level,
      aiPowered: structured.aiPowered,
      featured: structured.featured,
      displayOrder: structured.displayOrder,
      status: 'draft',
      contentCompleteness: 'pending_owner_input',
      pricingType: 'enquiry_only',
      onlineCourseFeeInr: null,
      optionalClassroomTotalInr: null,
      durationMonths: null,
      moduleCount: 0,
      draftVersionNumber: 1,
      publishedVersionNumber: null,
      hasUnpublishedDraftChanges: true,
      lockVersion: 1,
      publishedAt: null,
      updatedAt: nowIso,
      eduOsCourseId: null,
      legacySlugs: [],
      slugAliases: [],
      courseType: structured.courseType,
      draftData: structured,
      publishedData: null,
      archivedAt: null,
      createdAt: nowIso,
    };

    this.courseDetailsMap.set(created.id, created);
    this.courseVersionsMap.set(created.id, [
      {
        id: `ver-${this.nextId().slice(-6)}`,
        courseId: created.id,
        versionNumber: 1,
        status: 'draft',
        changeSummary: 'Initial draft course created',
        createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
        createdByEmail: DEV_PREVIEW_ADMIN_USER.email,
        createdAt: nowIso,
        publishedAt: null,
        snapshot: JSON.parse(JSON.stringify(structured)) as CourseStructuredContent,
      },
    ]);
    this.appendAdminAudit({
      action: 'course.created',
      resourceType: 'course',
      resourceId: created.id,
      metadata: { courseCode: cleanCode, slug: cleanSlug },
    });
    this.persistState();
    return created;
  }

  duplicateCourse(
    courseId: string,
    payload: { courseCode: string; slug: string; name: string }
  ): AdminCourseDetail {
    const source = this.buildAdminCourseDetailFromMaster(courseId);
    const cleanCode = payload.courseCode.trim().toUpperCase();
    const cleanSlug = payload.slug.trim().toLowerCase();
    const cleanName = payload.name.trim();
    const existingAll = this.listCourses({ page: 1, pageSize: 500 }).items;
    if (existingAll.some((c) => c.courseCode.toUpperCase() === cleanCode)) {
      throw new Error(`Course code ${cleanCode} already exists.`);
    }
    if (existingAll.some((c) => c.slug.toLowerCase() === cleanSlug)) {
      throw new Error(`Course slug /courses/${cleanSlug} already exists.`);
    }
    const nowIso = new Date().toISOString();
    const clonedId = `EE-CLONE-${this.nextId().slice(-6)}`;
    const clonedDraft: CourseStructuredContent = {
      ...(JSON.parse(JSON.stringify(source.draftData)) as CourseStructuredContent),
      courseCode: cleanCode,
      internalCode: cleanCode,
      slug: cleanSlug,
      name: cleanName,
      legacySlugs: [],
      seo: {
        ...source.draftData.seo,
        canonicalUrl: `/courses/${cleanSlug}`,
      },
    };
    const duplicated: AdminCourseDetail = {
      ...source,
      id: clonedId,
      courseCode: cleanCode,
      slug: cleanSlug,
      name: cleanName,
      status: 'draft',
      draftVersionNumber: 1,
      publishedVersionNumber: null,
      hasUnpublishedDraftChanges: true,
      lockVersion: 1,
      publishedAt: null,
      archivedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      draftData: clonedDraft,
      publishedData: null,
    };
    this.courseDetailsMap.set(clonedId, duplicated);
    this.courseVersionsMap.set(clonedId, [
      {
        id: `ver-${this.nextId().slice(-6)}`,
        courseId: clonedId,
        versionNumber: 1,
        status: 'draft',
        changeSummary: `Duplicated from ${source.courseCode}`,
        createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
        createdByEmail: DEV_PREVIEW_ADMIN_USER.email,
        createdAt: nowIso,
        publishedAt: null,
        snapshot: JSON.parse(JSON.stringify(clonedDraft)) as CourseStructuredContent,
      },
    ]);
    this.appendAdminAudit({
      action: 'course.duplicated',
      resourceType: 'course',
      resourceId: clonedId,
      metadata: { sourceCourseId: source.id, courseCode: cleanCode },
    });
    this.persistState();
    return duplicated;
  }

  updateCourse(
    courseId: string,
    payload: Record<string, unknown>
  ): AdminCourseDetail {
    const existing = this.buildAdminCourseDetailFromMaster(courseId);
    const rawYoutubeCandidate =
      payload.overviewYoutubeUrl !== undefined
        ? payload.overviewYoutubeUrl
        : payload.promoVideoUrl !== undefined
          ? payload.promoVideoUrl
          : payload.youtubePreviewUrl;
    const rawYoutube =
      typeof rawYoutubeCandidate === 'string'
        ? rawYoutubeCandidate.trim()
        : rawYoutubeCandidate === null
          ? null
          : undefined;

    let nextYoutubeUrl =
      existing.draftData.overviewYoutubeUrl ??
      existing.draftData.promoVideoUrl ??
      existing.draftData.youtubePreviewUrl ??
      null;
    if (rawYoutube !== undefined) {
      if (rawYoutube === null || rawYoutube === '') {
        nextYoutubeUrl = null;
      } else {
        const parsed = parseYouTubePreviewUrl(rawYoutube);
        if (!parsed.valid || !parsed.watchUrl) {
          throw new Error(
            parsed.error ?? 'Enter a valid HTTPS YouTube preview URL.'
          );
        }
        nextYoutubeUrl = parsed.watchUrl;
      }
    }

    const rawBanner =
      typeof payload.bannerImageUrl === 'string'
        ? payload.bannerImageUrl.trim()
        : payload.bannerImageUrl === null
          ? null
          : undefined;
    let nextBannerImageUrl =
      existing.draftData.bannerImageUrl ??
      existing.draftData.media?.bannerImageUrl ??
      null;
    if (rawBanner !== undefined) {
      const checkedBanner = validateCourseBannerImageUrl(rawBanner);
      if (!checkedBanner.valid) {
        throw new Error(
          checkedBanner.error ?? 'Enter a valid HTTPS, Google Drive file URL, or /images/... banner image URL.'
        );
      }
      nextBannerImageUrl = checkedBanner.normalizedUrl;
    }

    const rawGuideCandidate =
      payload.studentGuideYoutubeUrl !== undefined
        ? payload.studentGuideYoutubeUrl
        : payload.studentGuideVideoUrl;
    const rawGuideVideo =
      typeof rawGuideCandidate === 'string'
        ? rawGuideCandidate.trim()
        : rawGuideCandidate === null
          ? null
          : undefined;
    let nextStudentGuideVideoUrl =
      existing.draftData.studentGuideYoutubeUrl ??
      existing.draftData.studentGuideVideoUrl ??
      existing.draftData.media?.studentGuideVideoUrl ??
      null;
    if (rawGuideVideo !== undefined) {
      if (rawGuideVideo === null || rawGuideVideo === '') {
        nextStudentGuideVideoUrl = null;
      } else {
        const parsedGuide = parseYouTubePreviewUrl(rawGuideVideo);
        if (!parsedGuide.valid || !parsedGuide.watchUrl) {
          throw new Error(
            parsedGuide.error ?? 'Enter a valid HTTPS YouTube URL for Student Learning Guide.'
          );
        }
        nextStudentGuideVideoUrl = parsedGuide.watchUrl;
      }
    }

    const nextHasFreePreview =
      typeof payload.hasFreePreview === 'boolean'
        ? payload.hasFreePreview
        : (existing.draftData.hasFreePreview ?? true);
    const nextHasEbooksPdfs =
      typeof payload.hasEbooksPdfs === 'boolean'
        ? payload.hasEbooksPdfs
        : (existing.draftData.hasEbooksPdfs ?? true);
    const nextHasRecordedVideos =
      typeof payload.hasRecordedVideos === 'boolean'
        ? payload.hasRecordedVideos
        : (existing.draftData.hasRecordedVideos ?? false);
    const nextFreePreviewTitle =
      typeof payload.freePreviewTitle === 'string'
        ? payload.freePreviewTitle.trim() || null
        : payload.freePreviewTitle === null
          ? null
          : (existing.draftData.freePreviewTitle ?? null);
    const nextFreePreviewContent =
      typeof payload.freePreviewContent === 'string'
        ? payload.freePreviewContent.trim() || null
        : payload.freePreviewContent === null
          ? null
          : (existing.draftData.freePreviewContent ?? null);

    const nextName =
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim()
        : existing.name;
    const nextLevel =
      typeof payload.level === 'string'
        ? payload.level || null
        : payload.level === null
          ? null
          : existing.level;
    const nextAiPowered =
      typeof payload.aiPowered === 'boolean' || payload.aiPowered === null
        ? (payload.aiPowered as boolean | null)
        : existing.aiPowered;
    const nextFeatured =
      typeof payload.featured === 'boolean' ? payload.featured : existing.featured;
    const nextDisplayOrder =
      typeof payload.displayOrder === 'number'
        ? payload.displayOrder
        : existing.displayOrder;
    const nextCategoryId =
      typeof payload.categoryId === 'string'
        ? payload.categoryId || null
        : payload.categoryId === null
          ? null
          : existing.categoryId;
    const matchedCategory = nextCategoryId
      ? this.courseCategories.find((cat) => cat.id === nextCategoryId) ?? null
      : null;

    const nextDurationMonths =
      payload.academic &&
      typeof payload.academic === 'object' &&
      'durationMonths' in payload.academic
        ? ((payload.academic as { durationMonths?: number | null }).durationMonths ?? null)
        : existing.durationMonths;
    const nextDurationLabel =
      payload.academic &&
      typeof payload.academic === 'object' &&
      'durationLabel' in payload.academic
        ? ((payload.academic as { durationLabel?: string | null }).durationLabel ?? null)
        : existing.draftData.academic.durationLabel;
    const nextHighlights = Array.isArray(payload.highlights)
      ? (payload.highlights as string[]).map((h) => String(h).trim()).filter(Boolean)
      : existing.draftData.highlights;
    const nextCompleteness =
      typeof payload.contentCompleteness === 'string'
        ? (payload.contentCompleteness as CourseContentCompleteness)
        : existing.contentCompleteness;

    const nextDraft: CourseStructuredContent = {
      ...existing.draftData,
      name: nextName,
      fullForm:
        typeof payload.fullForm === 'string'
          ? payload.fullForm
          : payload.fullForm === null
            ? null
            : existing.draftData.fullForm,
      courseType:
        typeof payload.courseType === 'string'
          ? payload.courseType
          : payload.courseType === null
            ? null
            : existing.draftData.courseType,
      categoryId: nextCategoryId,
      categoryLabel: matchedCategory?.label ?? existing.categoryLabel,
      level: nextLevel,
      aiPowered: nextAiPowered,
      featured: nextFeatured,
      displayOrder: nextDisplayOrder,
      tagline:
        typeof payload.tagline === 'string'
          ? payload.tagline
          : payload.tagline === null
            ? null
            : existing.draftData.tagline,
      shortDescription:
        typeof payload.shortDescription === 'string'
          ? payload.shortDescription
          : payload.shortDescription === null
            ? null
            : existing.draftData.shortDescription,
      fullDescription:
        typeof payload.fullDescription === 'string'
          ? payload.fullDescription
          : payload.fullDescription === null
            ? null
            : existing.draftData.fullDescription,
      highlights: nextHighlights,
      academic: {
        ...existing.draftData.academic,
        durationMonths: nextDurationMonths,
        durationLabel: nextDurationLabel,
      },
      digitalAccess:
        payload.digitalAccess && typeof payload.digitalAccess === 'object'
          ? {
              ...existing.draftData.digitalAccess,
              ...(payload.digitalAccess as CourseStructuredContent['digitalAccess']),
            }
          : existing.draftData.digitalAccess,
      policies:
        payload.policies && typeof payload.policies === 'object'
          ? {
              ...existing.draftData.policies,
              ...(payload.policies as CourseStructuredContent['policies']),
            }
          : existing.draftData.policies,
      career:
        payload.career && typeof payload.career === 'object'
          ? {
              ...existing.draftData.career,
              ...(payload.career as CourseStructuredContent['career']),
            }
          : existing.draftData.career,
      seo:
        payload.seo && typeof payload.seo === 'object'
          ? {
              ...existing.draftData.seo,
              ...(payload.seo as CourseStructuredContent['seo']),
            }
          : existing.draftData.seo,
      verification:
        payload.verification && typeof payload.verification === 'object'
          ? {
              ...existing.draftData.verification,
              ...(payload.verification as CourseStructuredContent['verification']),
            }
          : existing.draftData.verification,
      hasFreePreview: nextHasFreePreview,
      hasEbooksPdfs: nextHasEbooksPdfs,
      hasRecordedVideos: nextHasRecordedVideos,
      freePreviewTitle: nextFreePreviewTitle,
      freePreviewContent: nextFreePreviewContent,
      bannerImageUrl: nextBannerImageUrl,
      overviewYoutubeUrl: nextYoutubeUrl,
      promoVideoUrl: nextYoutubeUrl,
      youtubePreviewUrl: nextYoutubeUrl,
      studentGuideYoutubeUrl: nextStudentGuideVideoUrl,
      studentGuideVideoUrl: nextStudentGuideVideoUrl,
      media: {
        ...existing.draftData.media,
        promoVideoUrl: nextYoutubeUrl,
        bannerImageUrl: nextBannerImageUrl,
        studentGuideVideoUrl: nextStudentGuideVideoUrl,
      },
    };

    const updated: AdminCourseDetail = {
      ...existing,
      name: nextName,
      fullForm: nextDraft.fullForm,
      categoryId: nextCategoryId,
      categoryLabel: nextDraft.categoryLabel,
      level: nextLevel,
      aiPowered: nextAiPowered,
      featured: nextFeatured,
      displayOrder: nextDisplayOrder,
      contentCompleteness: nextCompleteness,
      durationMonths: nextDurationMonths,
      courseType: nextDraft.courseType,
      draftVersionNumber: existing.draftVersionNumber + 1,
      hasUnpublishedDraftChanges: true,
      lockVersion: existing.lockVersion + 1,
      updatedAt: new Date().toISOString(),
      draftData: nextDraft,
    };

    this.courseDetailsMap.set(existing.id, updated);
    const changeSummary =
      typeof payload.changeSummary === 'string' && payload.changeSummary.trim()
        ? payload.changeSummary.trim()
        : 'Updated course draft details and storefront preview';
    this.appendCourseVersionSnapshot(updated, 'draft', changeSummary, null);
    this.appendAdminAudit({
      action: 'course.updated',
      resourceType: 'course',
      resourceId: updated.id,
      metadata: { versionNumber: updated.draftVersionNumber },
    });
    setDevPreviewCourseMedia(existing.slug, {
      bannerImageUrl: nextBannerImageUrl,
      overviewYoutubeUrl: nextYoutubeUrl,
      promoVideoUrl: nextYoutubeUrl,
      youtubePreviewUrl: nextYoutubeUrl,
      studentGuideYoutubeUrl: nextStudentGuideVideoUrl,
      studentGuideVideoUrl: nextStudentGuideVideoUrl,
      hasFreePreview: nextHasFreePreview,
      hasEbooksPdfs: nextHasEbooksPdfs,
      hasRecordedVideos: nextHasRecordedVideos,
      freePreviewTitle: nextFreePreviewTitle,
      freePreviewContent: nextFreePreviewContent,
    });
    this.persistState();
    return updated;
  }

  publishCourse(courseId: string, changeSummary: string): AdminCourseDetail {
    const existing = this.buildAdminCourseDetailFromMaster(courseId);
    const nowIso = new Date().toISOString();
    const published: AdminCourseDetail = {
      ...existing,
      status: 'published',
      publishedVersionNumber: existing.draftVersionNumber,
      hasUnpublishedDraftChanges: false,
      publishedAt: nowIso,
      updatedAt: nowIso,
      publishedData: JSON.parse(JSON.stringify(existing.draftData)) as CourseStructuredContent,
    };
    this.courseDetailsMap.set(existing.id, published);
    this.appendCourseVersionSnapshot(
      published,
      'published',
      changeSummary || `Published draft v${existing.draftVersionNumber} live`,
      nowIso
    );
    this.appendAdminAudit({
      action: 'course.published',
      resourceType: 'course',
      resourceId: published.id,
      metadata: { publishedVersionNumber: published.publishedVersionNumber },
    });
    const overviewUrl =
      existing.draftData.overviewYoutubeUrl ??
      existing.draftData.promoVideoUrl ??
      existing.draftData.youtubePreviewUrl ??
      null;
    const guideUrl =
      existing.draftData.studentGuideYoutubeUrl ??
      existing.draftData.studentGuideVideoUrl ??
      existing.draftData.media?.studentGuideVideoUrl ??
      null;
    setDevPreviewCourseMedia(existing.slug, {
      bannerImageUrl:
        existing.draftData.bannerImageUrl ??
        existing.draftData.media?.bannerImageUrl ??
        null,
      overviewYoutubeUrl: overviewUrl,
      promoVideoUrl: overviewUrl,
      youtubePreviewUrl: overviewUrl,
      studentGuideYoutubeUrl: guideUrl,
      studentGuideVideoUrl: guideUrl,
      hasFreePreview: existing.draftData.hasFreePreview ?? true,
      hasEbooksPdfs: existing.draftData.hasEbooksPdfs ?? true,
      hasRecordedVideos: existing.draftData.hasRecordedVideos ?? false,
      freePreviewTitle: existing.draftData.freePreviewTitle ?? null,
      freePreviewContent: existing.draftData.freePreviewContent ?? null,
    });
    this.persistState();
    return published;
  }

  unpublishCourse(courseId: string, reason: string): AdminCourseDetail {
    const existing = this.buildAdminCourseDetailFromMaster(courseId);
    const nowIso = new Date().toISOString();
    const updated: AdminCourseDetail = {
      ...existing,
      status: 'unpublished',
      updatedAt: nowIso,
    };
    this.courseDetailsMap.set(existing.id, updated);
    this.appendCourseVersionSnapshot(
      updated,
      'unpublished',
      reason || 'Unpublished course from public website',
      updated.publishedAt
    );
    this.appendAdminAudit({
      action: 'course.unpublished',
      resourceType: 'course',
      resourceId: updated.id,
      metadata: { reason },
    });
    this.persistState();
    return updated;
  }

  archiveCourse(
    courseId: string,
    payload: { nextStatus: 'archived' | 'discontinued'; reason: string }
  ): AdminCourseDetail {
    const existing = this.buildAdminCourseDetailFromMaster(courseId);
    const nowIso = new Date().toISOString();
    const updated: AdminCourseDetail = {
      ...existing,
      status: payload.nextStatus,
      archivedAt: nowIso,
      updatedAt: nowIso,
    };
    this.courseDetailsMap.set(existing.id, updated);
    this.appendCourseVersionSnapshot(
      updated,
      payload.nextStatus,
      payload.reason || `Marked course ${payload.nextStatus}`,
      updated.publishedAt
    );
    this.appendAdminAudit({
      action: 'course.archived',
      resourceType: 'course',
      resourceId: updated.id,
      metadata: { nextStatus: payload.nextStatus },
    });
    this.persistState();
    return updated;
  }

  getCoursePricing(courseId: string): {
    readonly courseId: string;
    readonly courseCode: string;
    readonly name: string;
    readonly lockVersion: number;
    readonly draftPricing: CourseCommercialDoc;
    readonly publishedPricing: CourseCommercialDoc | null;
    readonly feeVerificationStatus: CourseContentCompleteness;
    readonly priceHistory: readonly AdminPriceHistoryEntry[];
    readonly priceHistoryImmutable: boolean;
  } {
    const detail = this.buildAdminCourseDetailFromMaster(courseId);
    const history = this.priceHistoryMap.get(detail.id) ?? [];
    return {
      courseId: detail.id,
      courseCode: detail.courseCode,
      name: detail.name,
      lockVersion: detail.lockVersion,
      draftPricing: detail.draftData.commercial,
      publishedPricing: detail.publishedData?.commercial ?? null,
      feeVerificationStatus: detail.draftData.verification.feeVerificationStatus,
      priceHistory: history,
      priceHistoryImmutable: true,
    };
  }

  updateCoursePricing(
    courseId: string,
    payload: {
      expectedLockVersion?: number;
      pricingType: CoursePricingType;
      onlineCourseFeeInr: number | null;
      listFeeInr: number | null;
      promotionalFeeInr: number | null;
      discountLabel: string | null;
      discountValidFrom: string | null;
      discountValidUntil: string | null;
      effectiveFrom: string | null;
      installmentNote: string | null;
      paymentTerms: string | null;
      optionalClassroom: {
        available: boolean | null;
        campusLocation: string | null;
        durationMonths: number | null;
        installmentAmountInr: number | null;
        installmentCount: number | null;
        totalClassroomFeeInr: number | null;
        combinedTotalInr: number | null;
        paymentTermsNote: string | null;
      } | null;
      feeVerificationStatus?: CourseContentCompleteness;
      reason: string;
    }
  ): {
    readonly course: AdminCourseDetail;
    readonly priceHistoryEntry: AdminPriceHistoryEntry;
  } {
    const existing = this.buildAdminCourseDetailFromMaster(courseId);
    if (
      payload.expectedLockVersion !== undefined &&
      payload.expectedLockVersion !== existing.lockVersion
    ) {
      throw Object.assign(
        new Error('Course record was updated elsewhere. Reload pricing before saving.'),
        { status: 409, code: 'LOCK_VERSION_CONFLICT' }
      );
    }
    if (!payload.reason || payload.reason.trim().length < 5) {
      throw new Error('Mandatory audit reason (minimum 5 characters) is required for fee changes.');
    }

    const nowIso = new Date().toISOString();
    const prevCommercial = existing.draftData.commercial;
    const nextClassroom = payload.optionalClassroom
      ? {
          available: payload.optionalClassroom.available,
          strictlyOptional: true as const,
          campusLocation: payload.optionalClassroom.campusLocation,
          durationMonths: payload.optionalClassroom.durationMonths,
          installmentAmountInr: payload.optionalClassroom.installmentAmountInr,
          installmentCount: payload.optionalClassroom.installmentCount,
          totalClassroomFeeInr: payload.optionalClassroom.totalClassroomFeeInr,
          combinedTotalInr: payload.optionalClassroom.combinedTotalInr,
          paymentTermsNote: payload.optionalClassroom.paymentTermsNote,
        }
      : null;

    const nextCommercial: CourseCommercialDoc = {
      pricingType: payload.pricingType,
      currency: 'INR',
      onlineCourseFeeInr: payload.onlineCourseFeeInr,
      listFeeInr: payload.listFeeInr,
      promotionalFeeInr: payload.promotionalFeeInr,
      discountLabel: payload.discountLabel,
      discountValidFrom: payload.discountValidFrom,
      discountValidUntil: payload.discountValidUntil,
      effectiveFrom: payload.effectiveFrom,
      installmentNote: payload.installmentNote,
      existingStudentProtectionNote:
        prevCommercial.existingStudentProtectionNote ||
        'Existing enrolled students remain protected under their original fee schedule.',
      optionalClassroom: nextClassroom,
      paymentTerms: payload.paymentTerms,
    };

    const nextFeeStatus =
      payload.feeVerificationStatus ?? existing.draftData.verification.feeVerificationStatus;
    const nextDraft: CourseStructuredContent = {
      ...existing.draftData,
      commercial: nextCommercial,
      verification: {
        ...existing.draftData.verification,
        feeVerificationStatus: nextFeeStatus,
        lastUpdated: nowIso.slice(0, 10),
      },
    };

    const updated: AdminCourseDetail = {
      ...existing,
      pricingType: payload.pricingType,
      onlineCourseFeeInr: payload.onlineCourseFeeInr,
      optionalClassroomTotalInr: nextClassroom?.totalClassroomFeeInr ?? null,
      contentCompleteness:
        nextFeeStatus === 'owner_verified' ? 'owner_verified' : existing.contentCompleteness,
      draftVersionNumber: existing.draftVersionNumber + 1,
      hasUnpublishedDraftChanges: true,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
      draftData: nextDraft,
    };

    const priceHistoryEntry: AdminPriceHistoryEntry = {
      id: `ph-${this.nextId().slice(-6)}`,
      courseId: updated.id,
      pricingType: payload.pricingType,
      currency: 'INR',
      previousOnlineFeeInr: prevCommercial.onlineCourseFeeInr,
      newOnlineFeeInr: payload.onlineCourseFeeInr,
      previousClassroomFeeInr: prevCommercial.optionalClassroom?.totalClassroomFeeInr ?? null,
      newClassroomFeeInr: nextClassroom?.totalClassroomFeeInr ?? null,
      previousPromotionalFeeInr: prevCommercial.promotionalFeeInr,
      newPromotionalFeeInr: payload.promotionalFeeInr,
      previousListFeeInr: prevCommercial.listFeeInr,
      newListFeeInr: payload.listFeeInr,
      discountLabel: payload.discountLabel,
      discountValidFrom: payload.discountValidFrom,
      discountValidUntil: payload.discountValidUntil,
      effectiveAt: payload.effectiveFrom || nowIso,
      reason: payload.reason.trim(),
      isPublishedSnapshot: false,
      changedByUserId: DEV_PREVIEW_ADMIN_USER.id,
      changedByEmail: DEV_PREVIEW_ADMIN_USER.email,
      createdAt: nowIso,
    };

    this.courseDetailsMap.set(updated.id, updated);
    const existingHistory = this.priceHistoryMap.get(updated.id) ?? [];
    this.priceHistoryMap.set(updated.id, [priceHistoryEntry, ...existingHistory]);
    this.appendCourseVersionSnapshot(
      updated,
      'draft',
      `Pricing updated: ${payload.reason.trim()}`,
      null
    );
    this.appendAdminAudit({
      action: 'course.pricing_updated',
      resourceType: 'course_pricing',
      resourceId: updated.id,
      metadata: {
        pricingType: payload.pricingType,
        onlineCourseFeeInr: payload.onlineCourseFeeInr,
      },
    });
    this.persistState();
    return { course: updated, priceHistoryEntry };
  }

  getCourseSyllabus(courseId: string): {
    readonly courseId: string;
    readonly courseCode: string;
    readonly name: string;
    readonly lockVersion: number;
    readonly academic: CourseStructuredContent['academic'];
    readonly syllabusSourceStatus: CourseContentCompleteness;
  } {
    const detail = this.buildAdminCourseDetailFromMaster(courseId);
    return {
      courseId: detail.id,
      courseCode: detail.courseCode,
      name: detail.name,
      lockVersion: detail.lockVersion,
      academic: detail.draftData.academic,
      syllabusSourceStatus: detail.draftData.verification.syllabusSourceStatus,
    };
  }

  updateCourseSyllabus(
    courseId: string,
    payload: {
      expectedLockVersion?: number;
      changeSummary: string;
      durationMonths?: number | null;
      durationLabel?: string | null;
      modules: readonly CourseModuleDoc[];
      practicalTraining?: readonly string[];
      projects?: readonly string[];
      aiIntegrationSummary?: readonly string[];
      finalCapstone?: string | null;
      learningOutcomes?: readonly string[];
      syllabusSourceStatus?: CourseContentCompleteness;
    }
  ): { readonly course: AdminCourseDetail } {
    const existing = this.buildAdminCourseDetailFromMaster(courseId);
    if (
      payload.expectedLockVersion !== undefined &&
      payload.expectedLockVersion !== existing.lockVersion
    ) {
      throw Object.assign(
        new Error('Course record was updated elsewhere. Reload syllabus before saving.'),
        { status: 409, code: 'LOCK_VERSION_CONFLICT' }
      );
    }
    if (!payload.changeSummary || payload.changeSummary.trim().length < 5) {
      throw new Error('Change summary (minimum 5 characters) is required.');
    }

    const nowIso = new Date().toISOString();
    const prevAcademic = existing.draftData.academic;
    const nextDurationMonths =
      payload.durationMonths !== undefined ? payload.durationMonths : prevAcademic.durationMonths;
    const nextDurationLabel =
      payload.durationLabel !== undefined ? payload.durationLabel : prevAcademic.durationLabel;
    const nextModules = payload.modules.map((m, idx) => ({
      ...m,
      moduleNumber: idx + 1,
      topics: [...m.topics],
      topicGroups: [...m.topicGroups],
      practicalTraining: [...m.practicalTraining],
      projectsAndAssignments: [...m.projectsAndAssignments],
      aiIntegration: [...m.aiIntegration],
      learningOutcomes: [...m.learningOutcomes],
    }));

    const nextAcademic: CourseStructuredContent['academic'] = {
      durationMonths: nextDurationMonths,
      durationLabel: nextDurationLabel,
      moduleCount: nextModules.length,
      modules: nextModules,
      practicalTraining:
        payload.practicalTraining !== undefined
          ? [...payload.practicalTraining]
          : prevAcademic.practicalTraining,
      projects:
        payload.projects !== undefined ? [...payload.projects] : prevAcademic.projects,
      aiIntegrationSummary:
        payload.aiIntegrationSummary !== undefined
          ? [...payload.aiIntegrationSummary]
          : prevAcademic.aiIntegrationSummary,
      finalCapstone:
        payload.finalCapstone !== undefined
          ? payload.finalCapstone
          : prevAcademic.finalCapstone,
      learningOutcomes:
        payload.learningOutcomes !== undefined
          ? [...payload.learningOutcomes]
          : prevAcademic.learningOutcomes,
    };

    const nextSyllabusStatus =
      payload.syllabusSourceStatus ?? existing.draftData.verification.syllabusSourceStatus;
    const updated: AdminCourseDetail = {
      ...existing,
      durationMonths: nextDurationMonths,
      moduleCount: nextModules.length,
      draftVersionNumber: existing.draftVersionNumber + 1,
      hasUnpublishedDraftChanges: true,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
      draftData: {
        ...existing.draftData,
        academic: nextAcademic,
        verification: {
          ...existing.draftData.verification,
          syllabusSourceStatus: nextSyllabusStatus,
          lastUpdated: nowIso.slice(0, 10),
        },
      },
    };

    this.courseDetailsMap.set(updated.id, updated);
    this.appendCourseVersionSnapshot(
      updated,
      'draft',
      `Syllabus updated: ${payload.changeSummary.trim()}`,
      null
    );
    this.appendAdminAudit({
      action: 'course.syllabus_updated',
      resourceType: 'course_syllabus',
      resourceId: updated.id,
      metadata: { moduleCount: nextModules.length },
    });
    this.persistState();
    return { course: updated };
  }

  getCourseSyllabusPreview(courseId: string): {
    readonly previewOnly: true;
    readonly isPublishedLive: boolean;
    readonly draftVersionNumber: number;
    readonly publishedVersionNumber: number | null;
    readonly draftSnapshot: CourseStructuredContent;
  } {
    const detail = this.buildAdminCourseDetailFromMaster(courseId);
    return {
      previewOnly: true,
      isPublishedLive: detail.status === 'published' && !detail.hasUnpublishedDraftChanges,
      draftVersionNumber: detail.draftVersionNumber,
      publishedVersionNumber: detail.publishedVersionNumber,
      draftSnapshot: detail.draftData,
    };
  }

  listCourseVersions(
    courseId: string
  ): { readonly versions: readonly AdminCourseVersionSummary[] } {
    const detail = this.buildAdminCourseDetailFromMaster(courseId);
    this.ensureCourseInitialVersion(detail);
    const list = this.courseVersionsMap.get(detail.id) ?? [];
    return {
      versions: list.map(({ snapshot: _s, ...summary }) => summary),
    };
  }

  getCourseVersionDetail(
    courseId: string,
    versionId: string
  ): { readonly version: AdminCourseVersionDetail } {
    const detail = this.buildAdminCourseDetailFromMaster(courseId);
    this.ensureCourseInitialVersion(detail);
    const match = (this.courseVersionsMap.get(detail.id) ?? []).find(
      (v) => v.id === versionId
    );
    if (!match) throw new Error('Course version snapshot not found.');
    return { version: match };
  }

  restoreCourseVersion(
    courseId: string,
    versionId: string,
    changeSummary: string
  ): { readonly course: AdminCourseDetail } {
    const existing = this.buildAdminCourseDetailFromMaster(courseId);
    this.ensureCourseInitialVersion(existing);
    const match = (this.courseVersionsMap.get(existing.id) ?? []).find(
      (v) => v.id === versionId
    );
    if (!match) throw new Error('Course version snapshot not found.');
    if (!changeSummary || changeSummary.trim().length < 5) {
      throw new Error('Restore change summary (minimum 5 characters) is required.');
    }

    const nowIso = new Date().toISOString();
    const restoredSnapshot = JSON.parse(
      JSON.stringify(match.snapshot)
    ) as CourseStructuredContent;
    const updated: AdminCourseDetail = {
      ...existing,
      name: restoredSnapshot.name,
      fullForm: restoredSnapshot.fullForm,
      categoryId: restoredSnapshot.categoryId,
      categoryLabel: restoredSnapshot.categoryLabel,
      level: restoredSnapshot.level,
      aiPowered: restoredSnapshot.aiPowered,
      featured: restoredSnapshot.featured,
      displayOrder: restoredSnapshot.displayOrder,
      pricingType: restoredSnapshot.commercial.pricingType,
      onlineCourseFeeInr: restoredSnapshot.commercial.onlineCourseFeeInr,
      optionalClassroomTotalInr:
        restoredSnapshot.commercial.optionalClassroom?.totalClassroomFeeInr ?? null,
      durationMonths: restoredSnapshot.academic.durationMonths,
      moduleCount: restoredSnapshot.academic.modules.length,
      draftVersionNumber: existing.draftVersionNumber + 1,
      hasUnpublishedDraftChanges: true,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
      draftData: restoredSnapshot,
    };

    this.courseDetailsMap.set(updated.id, updated);
    this.appendCourseVersionSnapshot(
      updated,
      'draft',
      `Restored from v${match.versionNumber}: ${changeSummary.trim()}`,
      null
    );
    this.appendAdminAudit({
      action: 'course.version_restored',
      resourceType: 'course',
      resourceId: updated.id,
      metadata: { restoredFromVersion: match.versionNumber },
    });
    const overviewUrl =
      restoredSnapshot.overviewYoutubeUrl ??
      restoredSnapshot.promoVideoUrl ??
      restoredSnapshot.youtubePreviewUrl ??
      null;
    const guideUrl =
      restoredSnapshot.studentGuideYoutubeUrl ??
      restoredSnapshot.studentGuideVideoUrl ??
      restoredSnapshot.media?.studentGuideVideoUrl ??
      null;
    setDevPreviewCourseMedia(updated.slug, {
      bannerImageUrl:
        restoredSnapshot.bannerImageUrl ?? restoredSnapshot.media?.bannerImageUrl ?? null,
      overviewYoutubeUrl: overviewUrl,
      promoVideoUrl: overviewUrl,
      youtubePreviewUrl: overviewUrl,
      studentGuideYoutubeUrl: guideUrl,
      studentGuideVideoUrl: guideUrl,
      hasFreePreview: restoredSnapshot.hasFreePreview ?? true,
      hasEbooksPdfs: restoredSnapshot.hasEbooksPdfs ?? true,
      hasRecordedVideos: restoredSnapshot.hasRecordedVideos ?? false,
      freePreviewTitle: restoredSnapshot.freePreviewTitle ?? null,
      freePreviewContent: restoredSnapshot.freePreviewContent ?? null,
    });
    this.persistState();
    return { course: updated };
  }

  listCourses(
    params: ListAdminCoursesParams = {}
  ): PaginatedResponse<AdminCourseListItem> {
    const publicCourses = listPublicCourses();
    const seenIds = new Set<string>();
    const combined: AdminCourseListItem[] = [];

    for (const c of publicCourses) {
      seenIds.add(c.id);
      const override = this.courseDetailsMap.get(c.id);
      if (override) {
        const {
          draftData: _d,
          publishedData: _p,
          eduOsCourseId: _e,
          legacySlugs: _l,
          slugAliases: _sa,
          courseType: _ct,
          archivedAt: _aa,
          createdAt: _ca,
          ...summary
        } = override;
        combined.push(summary);
      } else {
        const idx = publicCourses.indexOf(c);
        combined.push({
          id: c.id,
          courseCode: c.code ?? `EE-CRS-${String(idx + 1).padStart(2, '0')}`,
          slug: c.slug,
          name: c.name,
          fullForm: c.fullForm,
          categoryId: c.category?.id ?? null,
          categoryLabel: c.category?.label ?? null,
          level: c.level,
          aiPowered: c.aiPowered,
          featured: c.featured === true,
          displayOrder: c.catalogOrder,
          status: 'published',
          contentCompleteness:
            c.commercial.onlineCourseFeeInr !== null ? 'owner_verified' : 'pending_owner_input',
          pricingType: c.commercial.onlineCourseFeeInr !== null ? 'paid' : 'enquiry_only',
          onlineCourseFeeInr: c.commercial.onlineCourseFeeInr,
          optionalClassroomTotalInr: c.commercial.optionalClassroom?.totalClassroomFeeInr ?? null,
          durationMonths: c.academic.durationMonths,
          moduleCount: c.academic.moduleCount,
          draftVersionNumber: 1,
          publishedVersionNumber: 1,
          hasUnpublishedDraftChanges: false,
          lockVersion: 1,
          publishedAt: hoursFromNow(-120),
          updatedAt: hoursFromNow(-24),
        });
      }
    }

    for (const extra of this.courseDetailsMap.values()) {
      if (seenIds.has(extra.id)) continue;
      const {
        draftData: _d,
        publishedData: _p,
        eduOsCourseId: _e,
        legacySlugs: _l,
        slugAliases: _sa,
        courseType: _ct,
        archivedAt: _aa,
        createdAt: _ca,
        ...summary
      } = extra;
      combined.push(summary);
    }

    let filtered = combined;
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.courseCode.toLowerCase().includes(q) ||
          c.slug.toLowerCase().includes(q) ||
          (c.fullForm ?? '').toLowerCase().includes(q)
      );
    }
    if (params.status) {
      filtered = filtered.filter((c) => c.status === params.status);
    }
    if (params.categoryId) {
      filtered = filtered.filter((c) => c.categoryId === params.categoryId);
    }
    if (params.featured === 'true') {
      filtered = filtered.filter((c) => c.featured);
    } else if (params.featured === 'false') {
      filtered = filtered.filter((c) => !c.featured);
    }
    if (params.aiPowered === 'true') {
      filtered = filtered.filter((c) => c.aiPowered === true);
    } else if (params.aiPowered === 'false') {
      filtered = filtered.filter((c) => c.aiPowered !== true);
    }
    if (params.completeness) {
      filtered = filtered.filter((c) => c.contentCompleteness === params.completeness);
    }
    if (params.pricingType) {
      filtered = filtered.filter((c) => c.pricingType === params.pricingType);
    }

    const sortBy = params.sortBy ?? 'displayOrder';
    const sortDir = params.sortDir ?? 'asc';
    filtered.sort((a, b) => {
      if (sortBy === 'displayOrder') {
        return sortDir === 'asc'
          ? a.displayOrder - b.displayOrder
          : b.displayOrder - a.displayOrder;
      }
      const av = String(a[sortBy] ?? '');
      const bv = String(b[sortBy] ?? '');
      return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    });

    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, Math.min(500, params.pageSize ?? 25));
    const total = filtered.length;
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  listCourseCategories(): { readonly categories: readonly AdminCourseCategorySummary[] } {
    const allCourses = this.listCourses({ page: 1, pageSize: 500 }).items;
    return {
      categories: [...this.courseCategories]
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((cat) => {
          const liveCount = allCourses.filter((c) => c.categoryId === cat.id).length;
          return {
            ...cat,
            courseCount: liveCount > 0 ? liveCount : cat.courseCount,
          };
        }),
    };
  }

  createCourseCategory(payload: {
    slug: string;
    label: string;
    description?: string | null;
    displayOrder?: number;
    isApproved?: boolean;
  }): { readonly category: AdminCourseCategorySummary } {
    const cleanSlug = payload.slug.trim().toLowerCase();
    const cleanLabel = payload.label.trim();
    if (!cleanSlug || !cleanLabel) {
      throw new Error('Category slug and label are required.');
    }
    if (this.courseCategories.some((c) => c.slug === cleanSlug)) {
      throw new Error(`Category slug "${cleanSlug}" already exists.`);
    }
    this.categorySeq += 1;
    const nowIso = new Date().toISOString();
    const created: Mutable<AdminCourseCategorySummary> = {
      id: `cat-${this.categorySeq}-${cleanSlug.slice(0, 12)}`,
      slug: cleanSlug,
      label: cleanLabel,
      description: payload.description?.trim() || null,
      displayOrder: payload.displayOrder ?? this.courseCategories.length + 1,
      isApproved: payload.isApproved ?? false,
      courseCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.courseCategories.push(created);
    this.appendAdminAudit({
      action: 'course_category.created',
      resourceType: 'course_category',
      resourceId: created.id,
      metadata: { slug: created.slug },
    });
    this.persistState();
    return { category: { ...created } };
  }

  updateCourseCategory(
    categoryId: string,
    payload: {
      slug?: string;
      label?: string;
      description?: string | null;
      displayOrder?: number;
      isApproved?: boolean;
    }
  ): { readonly category: AdminCourseCategorySummary } {
    const target = this.courseCategories.find((c) => c.id === categoryId);
    if (!target) throw new Error('Course category not found.');
    if (payload.slug !== undefined) target.slug = payload.slug.trim().toLowerCase();
    if (payload.label !== undefined) target.label = payload.label.trim();
    if (payload.description !== undefined) {
      target.description = payload.description?.trim() || null;
    }
    if (payload.displayOrder !== undefined) target.displayOrder = payload.displayOrder;
    if (payload.isApproved !== undefined) target.isApproved = payload.isApproved;
    target.updatedAt = new Date().toISOString();
    this.appendAdminAudit({
      action: 'course_category.updated',
      resourceType: 'course_category',
      resourceId: target.id,
      metadata: { isApproved: target.isApproved },
    });
    this.persistState();
    return { category: { ...target } };
  }

  listCmsPages(): { readonly pages: readonly AdminCmsPageSummary[] } {
    this.processScheduledCmsPublications();
    return {
      pages: Array.from(this.cmsPagesMap.values()),
    };
  }

  getCmsPage(pageId: string): { readonly page: AdminCmsPageSummary } {
    const page =
      this.cmsPagesMap.get(pageId) ??
      Array.from(this.cmsPagesMap.values()).find((p) => p.slug === pageId);
    if (!page) throw new Error('CMS page not found.');
    return { page };
  }

  updateCmsPage(
    pageId: string,
    payload: {
      expectedLockVersion?: number;
      title: string;
      changeSummary: string;
      content: CmsPageContent;
    }
  ): { readonly page: AdminCmsPageSummary } {
    const existing = this.cmsPagesMap.get(pageId);
    if (!existing) throw new Error('CMS page not found.');
    if (
      payload.expectedLockVersion !== undefined &&
      payload.expectedLockVersion !== existing.lockVersion
    ) {
      throw Object.assign(
        new Error('CMS page was updated elsewhere. Reload before saving.'),
        { status: 409, code: 'LOCK_VERSION_CONFLICT' }
      );
    }
    if (!payload.changeSummary || payload.changeSummary.trim().length < 5) {
      throw new Error('Change summary (minimum 5 characters) is required.');
    }

    const nowIso = new Date().toISOString();
    const cleanedTitle = stripCmsHtml(payload.title || existing.title);
    const cleanedContent = sanitizeCmsContent(payload.content);
    const updated: AdminCmsPageSummary = {
      ...existing,
      title: cleanedTitle,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
      draftContent: cleanedContent,
    };
    this.cmsPagesMap.set(existing.id, updated);
    const versions = this.cmsPageVersionsMap.get(existing.id) ?? [];
    const nextVersion = (versions[0]?.versionNumber ?? 1) + 1;
    this.cmsPageVersionsMap.set(existing.id, [
      {
        id: `cms-ver-${this.nextId().slice(-6)}`,
        pageId: existing.id,
        versionNumber: nextVersion,
        status: existing.status,
        changeSummary: payload.changeSummary.trim(),
        contentSnapshot: JSON.parse(JSON.stringify(updated.draftContent)) as CmsPageContent,
        createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
        createdAt: nowIso,
        publishedAt: null,
      },
      ...versions,
    ]);
    this.appendAdminAudit({
      action: 'cms.page_updated',
      resourceType: 'cms_page',
      resourceId: existing.id,
      metadata: { slug: existing.slug, versionNumber: nextVersion },
    });
    this.persistState();
    return { page: updated };
  }

  publishCmsPage(
    pageId: string,
    changeSummary: string
  ): { readonly page: AdminCmsPageSummary } {
    const existing = this.cmsPagesMap.get(pageId);
    if (!existing) throw new Error('CMS page not found.');
    const nowIso = new Date().toISOString();
    const versions = this.cmsPageVersionsMap.get(existing.id) ?? [];
    const nextVersion = (versions[0]?.versionNumber ?? 1) + 1;
    const published: AdminCmsPageSummary = {
      ...existing,
      status: 'published',
      publishedVersionNumber: nextVersion,
      lockVersion: existing.lockVersion + 1,
      publishedAt: nowIso,
      updatedAt: nowIso,
      publishedContent: JSON.parse(JSON.stringify(existing.draftContent)) as CmsPageContent,
    };
    this.cmsPagesMap.set(existing.id, published);
    this.cmsPageVersionsMap.set(existing.id, [
      {
        id: `cms-ver-${this.nextId().slice(-6)}`,
        pageId: existing.id,
        versionNumber: nextVersion,
        status: 'published',
        changeSummary: changeSummary.trim() || 'Published CMS draft to live site',
        contentSnapshot: JSON.parse(JSON.stringify(published.draftContent)) as CmsPageContent,
        createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
        createdAt: nowIso,
        publishedAt: nowIso,
      },
      ...versions,
    ]);
    this.appendAdminAudit({
      action: 'cms.page_published',
      resourceType: 'cms_page',
      resourceId: existing.id,
      metadata: { slug: existing.slug, publishedVersionNumber: nextVersion },
    });
    this.persistState();
    return { page: published };
  }

  unpublishCmsPage(
    pageId: string,
    reason: string
  ): { readonly page: AdminCmsPageSummary } {
    const existing = this.cmsPagesMap.get(pageId);
    if (!existing) throw new Error('CMS page not found.');
    const nowIso = new Date().toISOString();
    const updated: AdminCmsPageSummary = {
      ...existing,
      status: 'unpublished',
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
    };
    this.cmsPagesMap.set(existing.id, updated);
    const versions = this.cmsPageVersionsMap.get(existing.id) ?? [];
    const nextVersion = (versions[0]?.versionNumber ?? 1) + 1;
    this.cmsPageVersionsMap.set(existing.id, [
      {
        id: `cms-ver-${this.nextId().slice(-6)}`,
        pageId: existing.id,
        versionNumber: nextVersion,
        status: 'unpublished',
        changeSummary: reason.trim() || 'Unpublished CMS page',
        contentSnapshot: JSON.parse(JSON.stringify(updated.draftContent)) as CmsPageContent,
        createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
        createdAt: nowIso,
        publishedAt: null,
      },
      ...versions,
    ]);
    this.appendAdminAudit({
      action: 'cms.page_unpublished',
      resourceType: 'cms_page',
      resourceId: existing.id,
      metadata: { slug: existing.slug },
    });
    this.persistState();
    return { page: updated };
  }

  listCmsPageVersions(
    pageId: string
  ): { readonly versions: readonly AdminCmsPageVersionSummary[] } {
    if (!this.cmsPagesMap.has(pageId)) {
      throw new Error('CMS page not found.');
    }
    return {
      versions: this.cmsPageVersionsMap.get(pageId) ?? [],
    };
  }

  processScheduledCmsPublications(nowMs = Date.now()): number {
    let promoted = 0;
    for (const [id, page] of this.cmsPagesMap.entries()) {
      if (page.status !== 'scheduled' || !page.scheduledPublishAt) continue;
      const dueMs = new Date(page.scheduledPublishAt).getTime();
      if (!Number.isNaN(dueMs) && dueMs <= nowMs) {
        const nowIso = new Date(nowMs).toISOString();
        const versions = this.cmsPageVersionsMap.get(id) ?? [];
        const nextVersion = (versions[0]?.versionNumber ?? 1) + 1;
        const published: AdminCmsPageSummary = {
          ...page,
          status: 'published',
          publishedVersionNumber: nextVersion,
          lockVersion: page.lockVersion + 1,
          publishedAt: nowIso,
          scheduledPublishAt: null,
          updatedAt: nowIso,
          publishedContent: JSON.parse(
            JSON.stringify(page.draftContent)
          ) as CmsPageContent,
        };
        this.cmsPagesMap.set(id, published);
        this.cmsPageVersionsMap.set(id, [
          {
            id: `cms-ver-${this.nextId().slice(-6)}`,
            pageId: id,
            versionNumber: nextVersion,
            status: 'published',
            changeSummary: 'Auto-published scheduled CMS release',
            contentSnapshot: JSON.parse(
              JSON.stringify(published.draftContent)
            ) as CmsPageContent,
            createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
            createdAt: nowIso,
            publishedAt: nowIso,
          },
          ...versions,
        ]);
        this.appendAdminAudit({
          action: 'cms.page_scheduled_published',
          resourceType: 'cms_page',
          resourceId: id,
          metadata: { slug: page.slug, publishedVersionNumber: nextVersion },
        });
        promoted += 1;
      }
    }
    if (promoted > 0) {
      this.persistState();
    }
    return promoted;
  }

  scheduleCmsPage(
    pageId: string,
    scheduledPublishAt: string,
    changeSummary: string
  ): { readonly page: AdminCmsPageSummary } {
    const existing = this.cmsPagesMap.get(pageId);
    if (!existing) throw new Error('CMS page not found.');
    const parsedMs = new Date(scheduledPublishAt).getTime();
    if (Number.isNaN(parsedMs)) {
      throw new Error('Please provide a valid scheduled publication date and time.');
    }
    const nowIso = new Date().toISOString();
    const normalizedScheduleIso = new Date(parsedMs).toISOString();
    const versions = this.cmsPageVersionsMap.get(existing.id) ?? [];
    const nextVersion = (versions[0]?.versionNumber ?? 1) + 1;
    const updated: AdminCmsPageSummary = {
      ...existing,
      status: 'scheduled',
      scheduledPublishAt: normalizedScheduleIso,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
    };
    this.cmsPagesMap.set(existing.id, updated);
    this.cmsPageVersionsMap.set(existing.id, [
      {
        id: `cms-ver-${this.nextId().slice(-6)}`,
        pageId: existing.id,
        versionNumber: nextVersion,
        status: 'scheduled',
        changeSummary:
          changeSummary.trim() ||
          `Scheduled for publication at ${normalizedScheduleIso}`,
        contentSnapshot: JSON.parse(
          JSON.stringify(updated.draftContent)
        ) as CmsPageContent,
        createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
        createdAt: nowIso,
        publishedAt: null,
        scheduledPublishAt: normalizedScheduleIso,
      },
      ...versions,
    ]);
    this.appendAdminAudit({
      action: 'cms.page_scheduled',
      resourceType: 'cms_page',
      resourceId: existing.id,
      metadata: {
        slug: existing.slug,
        scheduledPublishAt: normalizedScheduleIso,
      },
    });
    this.persistState();
    // Auto-promote immediately if timestamp is already due
    this.processScheduledCmsPublications();
    return { page: this.cmsPagesMap.get(existing.id)! };
  }

  restoreCmsPageVersion(
    pageId: string,
    versionNumber: number
  ): { readonly page: AdminCmsPageSummary } {
    const existing = this.cmsPagesMap.get(pageId);
    if (!existing) throw new Error('CMS page not found.');
    const versions = this.cmsPageVersionsMap.get(existing.id) ?? [];
    const target = versions.find((v) => v.versionNumber === versionNumber);
    if (!target) {
      throw new Error(`Version v${versionNumber} not found for this page.`);
    }
    const nowIso = new Date().toISOString();
    const nextVersion = (versions[0]?.versionNumber ?? 1) + 1;
    const restoredDraft = JSON.parse(
      JSON.stringify(target.contentSnapshot)
    ) as CmsPageContent;
    const updated: AdminCmsPageSummary = {
      ...existing,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
      draftContent: restoredDraft,
    };
    this.cmsPagesMap.set(existing.id, updated);
    this.cmsPageVersionsMap.set(existing.id, [
      {
        id: `cms-ver-${this.nextId().slice(-6)}`,
        pageId: existing.id,
        versionNumber: nextVersion,
        status: existing.status,
        changeSummary: `Restored draft from historical version v${versionNumber}`,
        contentSnapshot: JSON.parse(
          JSON.stringify(restoredDraft)
        ) as CmsPageContent,
        createdByUserId: DEV_PREVIEW_ADMIN_USER.id,
        createdAt: nowIso,
        publishedAt: null,
      },
      ...versions,
    ]);
    this.appendAdminAudit({
      action: 'cms.page_version_restored',
      resourceType: 'cms_page',
      resourceId: existing.id,
      metadata: {
        slug: existing.slug,
        restoredFromVersion: versionNumber,
        newVersion: nextVersion,
      },
    });
    this.persistState();
    return { page: updated };
  }

  getPublishedCmsPageBySlug(slug: string): {
    readonly slug: string;
    readonly title: string;
    readonly publishedVersionNumber: number | null;
    readonly publishedAt: string | null;
    readonly content: CmsPageContent;
  } | null {
    this.processScheduledCmsPublications();
    const normalized = slug.trim().toLowerCase();
    const match = Array.from(this.cmsPagesMap.values()).find(
      (p) => p.slug === normalized
    );
    if (!match || match.status !== 'published' || !match.publishedContent) {
      return null;
    }
    return {
      slug: match.slug,
      title: match.title,
      publishedVersionNumber: match.publishedVersionNumber,
      publishedAt: match.publishedAt,
      content: match.publishedContent,
    };
  }

  listMediaAssets(params?: {
    courseId?: string;
    accessClassification?: MediaAccessClassification | '';
  }): {
    readonly items: readonly AdminMediaAssetSummary[];
    readonly storageStatus: MediaStorageStatus;
  } {
    let filtered = [...this.mediaAssets];
    if (params?.courseId) {
      filtered = filtered.filter((m) => m.courseId === params.courseId);
    }
    if (params?.accessClassification) {
      filtered = filtered.filter(
        (m) => m.accessClassification === params.accessClassification
      );
    }
    return {
      items: filtered,
      storageStatus: this.getCourseOverview().storageStatus,
    };
  }

  createMediaAssetMetadata(payload: {
    courseId: string | null;
    moduleNumber: number | null;
    assetRole: CourseMediaRole;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    storageObjectKey: string;
    publicUrl: string | null;
    accessClassification: MediaAccessClassification;
    altText: string | null;
  }): {
    readonly asset: AdminMediaAssetSummary;
    readonly storageStatus: MediaStorageStatus;
  } {
    if (!payload.fileName.trim() || !payload.storageObjectKey.trim()) {
      throw new Error('File name and storage object key are required.');
    }
    if (payload.storageObjectKey.includes('..')) {
      throw new Error('Invalid storage object key path.');
    }
    if (
      payload.accessClassification !== 'public_marketing' &&
      payload.publicUrl &&
      payload.publicUrl.trim()
    ) {
      throw new Error(
        'Public URLs are prohibited for non-public study material or B2B white-label media.'
      );
    }
    this.mediaSeq += 1;
    const asset: AdminMediaAssetSummary = {
      id: `media-${this.mediaSeq}-${this.nextId().slice(-6)}`,
      courseId: payload.courseId,
      moduleNumber: payload.moduleNumber,
      assetRole: payload.assetRole,
      fileName: payload.fileName.trim(),
      mimeType: payload.mimeType.trim(),
      fileSizeBytes: Math.max(0, payload.fileSizeBytes),
      storageProvider: 'local_metadata_registry',
      storageObjectKey: payload.storageObjectKey.trim(),
      publicUrl:
        payload.accessClassification === 'public_marketing'
          ? payload.publicUrl?.trim() || null
          : null,
      accessClassification: payload.accessClassification,
      altText: payload.altText?.trim() || null,
      uploadedByUserId: DEV_PREVIEW_ADMIN_USER.id,
      createdAt: new Date().toISOString(),
    };
    this.mediaAssets = [asset, ...this.mediaAssets];
    this.appendAdminAudit({
      action: 'course_media.registered',
      resourceType: 'media_asset',
      resourceId: asset.id,
      metadata: {
        assetRole: asset.assetRole,
        accessClassification: asset.accessClassification,
      },
    });
    this.persistState();
    return {
      asset,
      storageStatus: this.getCourseOverview().storageStatus,
    };
  }

  private toSafeAdminUserSummary(user: InternalAdminUser): SafeAdminUserSummary {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      mfaEnrolled: user.mfaEnrolled,
      mfaEnrolledAt: user.mfaEnrolledAt,
      roles: [...user.roles],
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  listUsers(
    params: ListAdminUsersParams = {}
  ): PaginatedResponse<SafeAdminUserSummary> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 20));
    let filtered = this.adminUsers.map((u) => this.toSafeAdminUserSummary(u));

    if (params.status) {
      filtered = filtered.filter((u) => u.status === params.status);
    }
    if (params.role) {
      filtered = filtered.filter((u) => u.roles.includes(params.role!));
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter(
        (u) =>
          u.email.toLowerCase().includes(q) ||
          (u.displayName ?? '').toLowerCase().includes(q) ||
          u.roles.some((r) => r.toLowerCase().includes(q))
      );
    }

    const sortBy = params.sortBy ?? 'createdAt';
    const sortDir = params.sortDir ?? 'desc';
    filtered.sort((a, b) => {
      const av = String(a[sortBy] ?? '');
      const bv = String(b[sortBy] ?? '');
      return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    });

    const total = filtered.length;
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      page,
      pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  }

  getUserDetail(userId: string): { readonly user: SafeAdminUserDetail } {
    const target = this.adminUsers.find((u) => u.id === userId);
    if (!target) {
      throw new Error('Administrator account not found.');
    }
    const activeSessionCount = this.adminSessions.filter(
      (s) => s.adminUserId === userId && s.status === 'active'
    ).length;
    const recentActivity = this.adminAuditLogs
      .filter((ev) => ev.actorUserId === userId || ev.resourceId === userId)
      .slice(0, 20);
    return {
      user: {
        ...this.toSafeAdminUserSummary(target),
        firebaseUid: target.firebaseUid,
        activeSessionCount,
        recentActivity,
      },
    };
  }

  createUser(payload: {
    firebaseUid?: string;
    email: string;
    displayName?: string | null;
    status?: 'pending' | 'active';
    roles: string[];
  }): { readonly user: SafeAdminUserSummary } {
    const normalizedEmail = payload.email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      throw new Error('Please provide a valid email address.');
    }
    if (this.adminUsers.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('An administrator account with this email already exists.');
    }
    const roles = Array.from(new Set(payload.roles.filter(Boolean)));
    if (roles.length === 0) {
      throw new Error('Select at least one role for the administrator account.');
    }

    const nowIso = new Date().toISOString();
    const resolvedUid =
      payload.firebaseUid && payload.firebaseUid.trim().length >= 6
        ? payload.firebaseUid.trim()
        : buildPreviewAdminUid(normalizedEmail);

    const created: InternalAdminUser = {
      id: this.nextId(),
      firebaseUid: resolvedUid,
      email: normalizedEmail,
      displayName: payload.displayName?.trim() || null,
      status: payload.status ?? 'active',
      mfaEnrolled: false,
      mfaEnrolledAt: null,
      roles,
      lastLoginAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.adminUsers.unshift(created);
    this.appendAdminAudit({
      action: 'admin.account_created',
      resourceType: 'admin_user',
      resourceId: created.id,
      metadata: {
        status: created.status,
        roleCount: created.roles.length,
        identityResolution: payload.firebaseUid ? 'explicit_uid' : 'auto_resolved',
      },
    });
    this.persistState();
    return { user: this.toSafeAdminUserSummary(created) };
  }

  updateUser(
    userId: string,
    payload: { displayName?: string | null; status?: AdminUserStatus }
  ): {
    readonly user: SafeAdminUserSummary;
    readonly revokedSessionCount: number;
  } {
    const target = this.adminUsers.find((u) => u.id === userId);
    if (!target) {
      throw new Error('Administrator account not found.');
    }
    const nowIso = new Date().toISOString();
    if (payload.displayName !== undefined) {
      target.displayName = payload.displayName ? payload.displayName.trim() : null;
    }
    let revokedSessionCount = 0;
    if (payload.status !== undefined) {
      if (
        target.id === DEV_PREVIEW_ADMIN_USER.id &&
        payload.status !== 'active'
      ) {
        throw new Error('Administrators cannot deactivate their own account.');
      }
      target.status = payload.status;
      if (payload.status === 'suspended' || payload.status === 'disabled') {
        for (const sess of this.adminSessions) {
          if (sess.adminUserId === target.id && sess.status === 'active') {
            sess.status = 'revoked';
            sess.revokedAt = nowIso;
            sess.revokedReason = `account_${payload.status}`;
            revokedSessionCount += 1;
          }
        }
      }
    }
    target.updatedAt = nowIso;

    for (const sess of this.adminSessions) {
      if (sess.adminUserId === target.id) {
        sess.adminDisplayName = target.displayName;
      }
    }

    this.appendAdminAudit({
      action: 'admin.account_updated',
      resourceType: 'admin_user',
      resourceId: target.id,
      metadata: {
        status: target.status,
        revokedSessionCount,
      },
    });
    this.persistState();
    return {
      user: this.toSafeAdminUserSummary(target),
      revokedSessionCount,
    };
  }

  updateUserRoles(
    userId: string,
    roles: string[]
  ): {
    readonly user: SafeAdminUserSummary;
    readonly revokedSessionCount: number;
  } {
    const target = this.adminUsers.find((u) => u.id === userId);
    if (!target) {
      throw new Error('Administrator account not found.');
    }
    const uniqueRoles = Array.from(new Set(roles.filter(Boolean)));
    if (uniqueRoles.length === 0) {
      throw new Error('At least one role is required.');
    }
    const nowIso = new Date().toISOString();
    target.roles = uniqueRoles;
    target.updatedAt = nowIso;

    let revokedSessionCount = 0;
    const requiresMfa = uniqueRoles.some((r) =>
      ['OWNER', 'SUPER_ADMIN', 'ADMIN'].includes(r)
    );
    if (requiresMfa && !target.mfaEnrolled) {
      for (const sess of this.adminSessions) {
        if (sess.adminUserId === target.id && sess.status === 'active') {
          sess.status = 'revoked';
          sess.revokedAt = nowIso;
          sess.revokedReason = 'mfa_policy_enforcement';
          revokedSessionCount += 1;
        }
      }
    }

    for (const sess of this.adminSessions) {
      if (sess.adminUserId === target.id) {
        sess.adminRoles = [...uniqueRoles];
      }
    }

    this.appendAdminAudit({
      action: 'admin.roles_updated',
      resourceType: 'admin_user',
      resourceId: target.id,
      metadata: {
        roleCount: uniqueRoles.length,
        revokedSessionCount,
      },
    });
    this.persistState();
    return {
      user: this.toSafeAdminUserSummary(target),
      revokedSessionCount,
    };
  }

  revokeAllUserSessions(userId: string): {
    readonly userId: string;
    readonly revokedCount: number;
  } {
    const target = this.adminUsers.find((u) => u.id === userId);
    if (!target) {
      throw new Error('Administrator account not found.');
    }
    const nowIso = new Date().toISOString();
    let revokedCount = 0;
    for (const sess of this.adminSessions) {
      if (sess.adminUserId === userId && sess.status === 'active') {
        sess.status = 'revoked';
        sess.revokedAt = nowIso;
        sess.revokedReason = 'admin_revoked_all_sessions';
        revokedCount += 1;
      }
    }
    this.appendAdminAudit({
      action: 'admin.sessions_revoked_all',
      resourceType: 'admin_user',
      resourceId: userId,
      metadata: { revokedCount },
    });
    this.persistState();
    return { userId, revokedCount };
  }

  listRoles(): {
    readonly roles: readonly SafeAdminRoleSummary[];
    readonly customRolesSupported: boolean;
  } {
    return {
      customRolesSupported: false,
      roles: this.adminRoles.map((role) => ({
        ...role,
        assignedUserCount: this.adminUsers.filter((u) =>
          u.roles.includes(role.roleKey)
        ).length,
        permissions: [...role.permissions],
      })),
    };
  }

  updateRolePermissions(
    roleId: string,
    permissions: string[]
  ): { readonly role: SafeAdminRoleSummary } {
    const role = this.adminRoles.find((r) => r.id === roleId);
    if (!role) {
      throw new Error('Role not found.');
    }
    if (role.roleKey === 'OWNER') {
      throw new Error('Core OWNER permissions cannot be modified.');
    }
    role.permissions = Array.from(new Set(permissions)).sort();
    role.updatedAt = new Date().toISOString();
    this.appendAdminAudit({
      action: 'rbac.permission_changed',
      resourceType: 'admin_role',
      resourceId: role.id,
      metadata: {
        roleKey: role.roleKey,
        permissionCount: role.permissions.length,
      },
    });
    this.persistState();
    return {
      role: {
        ...role,
        assignedUserCount: this.adminUsers.filter((u) =>
          u.roles.includes(role.roleKey)
        ).length,
        permissions: [...role.permissions],
      },
    };
  }

  listPermissions(): { readonly permissions: readonly SafeAdminPermissionSummary[] } {
    return {
      permissions: DEV_PREVIEW_ADMIN_USER.permissions.map((key, idx) => {
        const parts = key.split('.');
        return {
          id: `perm-${idx + 1}`,
          permissionKey: key,
          resource: parts[0] ?? 'system',
          action: parts.slice(1).join('.') || 'view',
          description: `System permission ${key}`,
          isSystemManaged: true,
        };
      }),
    };
  }

  listSessions(
    params: ListAdminSessionsParams = {}
  ): PaginatedResponse<SafeAdminSessionSummary> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 25));
    let filtered = this.adminSessions.map((s) => ({
      ...s,
      adminRoles: [...s.adminRoles],
    }));

    if (params.userId) {
      filtered = filtered.filter((s) => s.adminUserId === params.userId);
    }
    const statusFilter = params.status ?? 'active';
    if (statusFilter !== 'all') {
      filtered = filtered.filter((s) => s.status === statusFilter);
    }

    const total = filtered.length;
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      page,
      pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  }

  revokeSession(
    sessionId: string
  ): { readonly session: SafeAdminSessionSummary } {
    const sess = this.adminSessions.find((s) => s.id === sessionId);
    if (!sess) {
      throw new Error('Session not found.');
    }
    if (sess.status === 'active') {
      sess.status = 'revoked';
      sess.revokedAt = new Date().toISOString();
      sess.revokedReason = 'admin_revoked_session';
      this.loginHistory = [
        {
          id: `login-hist-${this.nextId().slice(-6)}`,
          email: sess.adminEmail,
          displayName: sess.adminDisplayName ?? sess.adminEmail,
          roles: [...sess.adminRoles],
          eventType: 'SESSION_REVOKED' as const,
          outcome: 'success' as const,
          deviceSummary: sess.userAgentSummary ?? 'Admin Session',
          ipLabel: 'Revoked by Admin',
          occurredAt: sess.revokedAt,
        },
        ...this.loginHistory,
      ].slice(0, 100);
    }
    this.appendAdminAudit({
      action: 'admin.session_revoked',
      resourceType: 'auth_session',
      resourceId: sess.id,
      metadata: { targetAdminUserId: sess.adminUserId },
    });
    this.persistState();
    return { session: { ...sess, adminRoles: [...sess.adminRoles] } };
  }

  getAuditFilterMeta(): AuditFilterMetaResponse {
    const actions = Array.from(
      new Set(this.adminAuditLogs.map((l) => l.action))
    ).sort();
    const resourceTypes = Array.from(
      new Set(this.adminAuditLogs.map((l) => l.resourceType))
    ).sort();
    return {
      actions,
      resourceTypes,
      outcomes: ['success', 'failure', 'denied'],
      immutable: true,
    };
  }

  listAuditLogs(
    params: ListAuditLogsParams = {}
  ): PaginatedResponse<SafeAuditLogSummary> & { readonly immutable: boolean } {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 25));
    let filtered = [...this.adminAuditLogs];

    if (params.action) {
      filtered = filtered.filter((l) => l.action === params.action);
    }
    if (params.resourceType) {
      filtered = filtered.filter((l) => l.resourceType === params.resourceType);
    }
    if (params.outcome) {
      filtered = filtered.filter((l) => l.outcome === params.outcome);
    }
    if (params.actorUserId) {
      filtered = filtered.filter((l) => l.actorUserId === params.actorUserId);
    }
    if (params.dateFrom) {
      const fromMs = new Date(params.dateFrom).getTime();
      if (!Number.isNaN(fromMs)) {
        filtered = filtered.filter(
          (l) => new Date(l.occurredAt).getTime() >= fromMs
        );
      }
    }
    if (params.dateTo) {
      const toMs = new Date(params.dateTo).getTime();
      if (!Number.isNaN(toMs)) {
        filtered = filtered.filter(
          (l) => new Date(l.occurredAt).getTime() <= toMs
        );
      }
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter(
        (l) =>
          l.action.toLowerCase().includes(q) ||
          l.resourceType.toLowerCase().includes(q) ||
          (l.resourceId ?? '').toLowerCase().includes(q) ||
          (l.actorEmail ?? '').toLowerCase().includes(q) ||
          (l.actorDisplayName ?? '').toLowerCase().includes(q)
      );
    }

    const total = filtered.length;
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      page,
      pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      immutable: true,
    };
  }

  getAuditLogDetail(
    auditId: string
  ): { readonly event: SafeAuditLogSummary; readonly immutable: boolean } {
    const event = this.adminAuditLogs.find((l) => l.id === auditId);
    if (!event) {
      throw new Error('Audit log record not found.');
    }
    return { event, immutable: true };
  }

  // ---------------------------------------------------------------------------
  // CRM LEADS & COUNSELOR WORKSPACE
  // ---------------------------------------------------------------------------

  listCounselors(): { readonly counselors: readonly CrmCounselorDto[] } {
    return { counselors: [...COUNSELORS] };
  }

  getCrmKpis(): { readonly kpis: CrmDashboardKpisDto } {
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);

    const terminal = new Set<CrmLeadStatus>(['CONVERTED', 'LOST', 'NOT_INTERESTED', 'ARCHIVED']);

    let newLeads = 0;
    let myLeads = 0;
    let todayFollowUps = 0;
    let overdueFollowUps = 0;
    let hotLeads = 0;
    let convertedLeads = 0;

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

    for (const lead of this.leads) {
      const temp = lead.temperature ?? deriveDefaultLeadTemperature(lead.priority);
      pipelineCounts[lead.status] = (pipelineCounts[lead.status] ?? 0) + 1;
      temperatureCounts[temp] = (temperatureCounts[temp] ?? 0) + 1;

      if (lead.status === 'NEW') newLeads += 1;
      if (lead.assignedCounselorId === DEV_PREVIEW_ADMIN_USER.id) myLeads += 1;
      if (lead.status === 'CONVERTED') convertedLeads += 1;
      if ((temp === 'HOT' || lead.priority === 'HOT') && !terminal.has(lead.status)) {
        hotLeads += 1;
      }

      if (lead.nextFollowUpAt && !terminal.has(lead.status)) {
        const dt = new Date(lead.nextFollowUpAt);
        if (dt < now) overdueFollowUps += 1;
        if (dt >= startOfDay && dt <= endOfDay) todayFollowUps += 1;
      }
    }

    const totalLeads = this.leads.length;
    const conversionRatePercent =
      totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 1000) / 10 : 0;

    return {
      kpis: {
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
      },
    };
  }

  listCrmLeads(params: ListCrmLeadsParams = {}): PaginatedResponse<CrmLeadDto> {
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);
    const terminal = new Set<CrmLeadStatus>(['CONVERTED', 'LOST', 'NOT_INTERESTED', 'ARCHIVED']);

    let filtered = [...this.leads];

    if (params.tab === 'my_leads') {
      filtered = filtered.filter((l) => l.assignedCounselorId === DEV_PREVIEW_ADMIN_USER.id);
    } else if (params.tab === 'today_followups') {
      filtered = filtered.filter((l) => {
        if (!l.nextFollowUpAt || terminal.has(l.status)) return false;
        const dt = new Date(l.nextFollowUpAt);
        return dt >= startOfDay && dt <= endOfDay;
      });
    } else if (params.tab === 'overdue') {
      filtered = filtered.filter((l) => {
        if (!l.nextFollowUpAt || terminal.has(l.status)) return false;
        return new Date(l.nextFollowUpAt) < now;
      });
    } else if (params.tab === 'hot_leads') {
      filtered = filtered.filter((l) => {
        const temp = l.temperature ?? deriveDefaultLeadTemperature(l.priority);
        return (temp === 'HOT' || l.priority === 'HOT') && !terminal.has(l.status);
      });
    }

    if (params.status) {
      filtered = filtered.filter((l) => l.status === params.status);
    }
    if (params.priority) {
      filtered = filtered.filter((l) => l.priority === params.priority);
    }
    if (params.temperature) {
      filtered = filtered.filter(
        (l) => (l.temperature ?? deriveDefaultLeadTemperature(l.priority)) === params.temperature
      );
    }
    if (params.source) {
      filtered = filtered.filter((l) => l.source === params.source);
    }
    if (params.assignedCounselorId) {
      filtered = filtered.filter((l) => l.assignedCounselorId === params.assignedCounselorId);
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter(
        (l) =>
          l.fullName.toLowerCase().includes(q) ||
          l.mobile.includes(q) ||
          l.leadRef.toLowerCase().includes(q) ||
          (l.courseTitle ?? '').toLowerCase().includes(q) ||
          (l.cityOrArea ?? '').toLowerCase().includes(q) ||
          (l.nextAction ?? '').toLowerCase().includes(q) ||
          (l.remarks ?? '').toLowerCase().includes(q)
      );
    }

    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

    return {
      items: slice.map((l) => this.toLeadDto(l)),
      page,
      pageSize,
      total,
      totalPages,
    };
  }

  findPotentialDuplicateLeads(params: {
    readonly mobile?: string | null;
    readonly email?: string | null;
    readonly fullName?: string | null;
    readonly excludeLeadId?: string | null;
  }): readonly CrmDuplicateMatchDto[] {
    const rawDigits = (params.mobile ?? '').replace(/\D/g, '');
    const normalizedPhone =
      rawDigits.length === 12 && rawDigits.startsWith('91')
        ? rawDigits.slice(2)
        : rawDigits.length === 11 && rawDigits.startsWith('0')
          ? rawDigits.slice(1)
          : rawDigits;
    const hasPhone = normalizedPhone.length >= 10;
    const normalizedEmail = (params.email ?? '').trim().toLowerCase();
    const hasEmail = normalizedEmail.includes('@') && normalizedEmail.length >= 5;
    const normalizedName = (params.fullName ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    const hasName = normalizedName.length >= 3;

    if (!hasPhone && !hasEmail && !hasName) {
      return [];
    }

    const matches: CrmDuplicateMatchDto[] = [];
    for (const lead of this.leads) {
      if (params.excludeLeadId && lead.id === params.excludeLeadId) continue;
      const reasons: CrmDuplicateMatchReason[] = [];
      const leadDigits = lead.mobile.replace(/\D/g, '').slice(-10);
      if (hasPhone && leadDigits === normalizedPhone.slice(-10)) {
        reasons.push('PHONE');
      }
      if (hasEmail && lead.email && lead.email.trim().toLowerCase() === normalizedEmail) {
        reasons.push('EMAIL');
      }
      if (
        hasName &&
        lead.fullName.trim().toLowerCase().replace(/\s+/g, ' ') === normalizedName
      ) {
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

  getCrmLeadDetail(leadId: string): { readonly lead: CrmLeadDetailDto } {
    const match = this.leads.find((l) => l.id === leadId);
    if (!match) {
      throw new Error('CRM lead not found.');
    }
    return {
      lead: {
        ...this.toLeadDto(match),
        followUps: [...match.followUps],
        statusHistory: [...match.statusHistory],
      },
    };
  }

  createCrmLead(payload: CreateCrmLeadPayload): { readonly lead: CrmLeadDto } {
    const nowIso = new Date().toISOString();
    this.leadSeq += 1;
    const counselorId = payload.assignedCounselorId ?? DEV_PREVIEW_ADMIN_USER.id;
    const priority = payload.priority || 'MEDIUM';
    const created: InternalLead = {
      id: this.nextId(),
      leadRef: `EE-LD-2026-${String(this.leadSeq).padStart(5, '0')}`,
      fullName: payload.fullName.trim(),
      mobile: payload.mobile.replace(/\D/g, '').slice(-10),
      email: payload.email?.trim() || null,
      cityOrArea: payload.cityOrArea?.trim() || null,
      qualification: payload.qualification?.trim() || null,
      organizationName: payload.organizationName?.trim() || null,
      courseSlug: payload.courseSlug || null,
      courseTitle: payload.courseTitle || null,
      learningMode: payload.learningMode || 'Online',
      source: payload.source || 'MANUAL_ADMIN',
      sourceDetail: payload.sourceDetail || 'Admin Dashboard',
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      status: 'NEW',
      priority,
      temperature: payload.temperature ?? deriveDefaultLeadTemperature(priority),
      assignedCounselorId: counselorId,
      assignedCounselorLabel: this.counselorLabel(counselorId),
      nextFollowUpAt: payload.nextFollowUpAt || null,
      nextAction: payload.nextAction?.trim() || null,
      lastContactedAt: null,
      message: payload.message?.trim() || null,
      remarks: payload.remarks?.trim() || null,
      closureReason: null,
      convertedAdmissionId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      followUps: [],
      statusHistory: [
        {
          id: this.nextId(),
          leadId: '',
          previousStatus: null,
          nextStatus: 'NEW',
          reason: 'Lead created in CRM',
          changedByUserId: DEV_PREVIEW_ADMIN_USER.id,
          changedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
          createdAt: nowIso,
        },
      ],
    };
    if (created.statusHistory[0]) {
      created.statusHistory[0] = {
        ...created.statusHistory[0],
        leadId: created.id,
      };
    }
    this.leads.unshift(created);
    this.persistState();
    return { lead: this.toLeadDto(created) };
  }

  recordPublicEnquiryPreviewFallback(payload: {
    readonly fullName: string;
    readonly mobile: string;
    readonly email?: string | null;
    readonly cityOrArea?: string | null;
    readonly qualification?: string | null;
    readonly courseSlug?: string | null;
    readonly courseTitle?: string | null;
    readonly learningMode?: string | null;
    readonly source: CrmLeadSource;
    readonly sourceDetail?: string | null;
    readonly utmSource?: string | null;
    readonly utmMedium?: string | null;
    readonly utmCampaign?: string | null;
    readonly message?: string | null;
  }): { readonly lead: CrmLeadDto; readonly previewRef: string } {
    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    this.leadSeq += 1;
    const previewRef = `EE-PRV-${year}-${String(this.leadSeq).padStart(4, '0')}`;
    const counselorId = DEV_PREVIEW_ADMIN_USER.id;
    const sourceDetail =
      payload.sourceDetail?.trim() ||
      'Course Enquiry (Preview Fallback · Pending Live Sync)';
    const leadId = this.nextId();
    const created: InternalLead = {
      id: leadId,
      leadRef: previewRef,
      fullName: payload.fullName.trim(),
      mobile: payload.mobile.replace(/\D/g, '').slice(-10),
      email: payload.email?.trim() || null,
      cityOrArea: payload.cityOrArea?.trim() || null,
      qualification: payload.qualification?.trim() || null,
      organizationName: null,
      courseSlug: payload.courseSlug?.trim() || null,
      courseTitle: payload.courseTitle?.trim() || null,
      learningMode: payload.learningMode?.trim() || 'Online',
      source: payload.source,
      sourceDetail,
      utmSource: payload.utmSource?.trim() || null,
      utmMedium: payload.utmMedium?.trim() || null,
      utmCampaign: payload.utmCampaign?.trim() || null,
      status: 'NEW',
      priority: 'HIGH',
      temperature: 'WARM',
      assignedCounselorId: counselorId,
      assignedCounselorLabel: this.counselorLabel(counselorId),
      nextFollowUpAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      nextAction: `Follow up on preview enquiry ${previewRef} (pending live sync)`,
      lastContactedAt: null,
      message: payload.message?.trim() || null,
      remarks: `[Preview Fallback · Pending Live Sync] Ref: ${previewRef} — Captured locally while live CRM backend was unavailable.`,
      closureReason: null,
      convertedAdmissionId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      followUps: [],
      statusHistory: [
        {
          id: this.nextId(),
          leadId,
          previousStatus: null,
          nextStatus: 'NEW',
          reason: `Preview fallback enquiry captured locally (${previewRef} · pending live CRM sync)`,
          changedByUserId: counselorId,
          changedByLabel: 'Public Website (Preview Fallback)',
          createdAt: nowIso,
        },
      ],
    };
    this.leads.unshift(created);
    this.persistState();
    return { lead: this.toLeadDto(created), previewRef };
  }

  updateCrmLead(leadId: string, patch: UpdateCrmLeadPayload): { readonly lead: CrmLeadDto } {
    const lead = this.leads.find((l) => l.id === leadId);
    if (!lead) throw new Error('CRM lead not found.');
    const nowIso = new Date().toISOString();
    if (patch.fullName !== undefined) lead.fullName = patch.fullName.trim();
    if (patch.mobile !== undefined) {
      lead.mobile = patch.mobile.replace(/\D/g, '').slice(-10);
    }
    if (patch.email !== undefined) lead.email = patch.email;
    if (patch.cityOrArea !== undefined) lead.cityOrArea = patch.cityOrArea;
    if (patch.qualification !== undefined) lead.qualification = patch.qualification;
    if (patch.organizationName !== undefined) {
      lead.organizationName = patch.organizationName?.trim() || null;
    }
    if (patch.courseSlug !== undefined) lead.courseSlug = patch.courseSlug;
    if (patch.courseTitle !== undefined) lead.courseTitle = patch.courseTitle;
    if (patch.learningMode !== undefined) lead.learningMode = patch.learningMode;
    if (patch.source !== undefined) lead.source = patch.source;
    if (patch.sourceDetail !== undefined) lead.sourceDetail = patch.sourceDetail;
    if (patch.priority !== undefined) lead.priority = patch.priority;
    if (patch.temperature !== undefined) lead.temperature = patch.temperature;
    if (patch.assignedCounselorId !== undefined && patch.assignedCounselorId !== lead.assignedCounselorId) {
      const prevLabel = lead.assignedCounselorLabel || 'Unassigned';
      const nextLabel = this.counselorLabel(patch.assignedCounselorId) || 'Unassigned';
      lead.assignedCounselorId = patch.assignedCounselorId;
      lead.assignedCounselorLabel = this.counselorLabel(patch.assignedCounselorId);
      lead.followUps.unshift({
        id: this.nextId(),
        leadId: lead.id,
        counselorUserId: DEV_PREVIEW_ADMIN_USER.id,
        counselorLabel: DEV_PREVIEW_ADMIN_USER.displayName,
        channel: 'NOTE',
        summary: `Reassigned counselor from ${prevLabel} to ${nextLabel}.`,
        outcome: 'Counselor updated',
        nextFollowUpAt: lead.nextFollowUpAt,
        createdAt: nowIso,
      });
    }
    if (patch.nextFollowUpAt !== undefined) lead.nextFollowUpAt = patch.nextFollowUpAt;
    if (patch.nextAction !== undefined) lead.nextAction = patch.nextAction?.trim() || null;
    if (patch.message !== undefined) lead.message = patch.message;
    if (patch.remarks !== undefined) lead.remarks = patch.remarks?.trim() || null;
    lead.updatedAt = nowIso;
    this.persistState();
    return { lead: this.toLeadDto(lead) };
  }

  assignCrmLead(leadId: string, counselorUserId: string | null): { readonly lead: CrmLeadDto } {
    const lead = this.leads.find((l) => l.id === leadId);
    if (!lead) throw new Error('CRM lead not found.');
    const nowIso = new Date().toISOString();
    const prevLabel = lead.assignedCounselorLabel || 'Unassigned';
    const nextLabel = this.counselorLabel(counselorUserId) || 'Unassigned';
    const changed = lead.assignedCounselorId !== counselorUserId;
    lead.assignedCounselorId = counselorUserId;
    lead.assignedCounselorLabel = this.counselorLabel(counselorUserId);
    if (changed) {
      lead.followUps.unshift({
        id: this.nextId(),
        leadId: lead.id,
        counselorUserId: DEV_PREVIEW_ADMIN_USER.id,
        counselorLabel: DEV_PREVIEW_ADMIN_USER.displayName,
        channel: 'NOTE',
        summary: `Assigned counselor changed from ${prevLabel} to ${nextLabel}.`,
        outcome: 'Counselor assignment updated',
        nextFollowUpAt: lead.nextFollowUpAt,
        createdAt: nowIso,
      });
    }
    lead.updatedAt = nowIso;
    this.persistState();
    return { lead: this.toLeadDto(lead) };
  }

  transitionCrmLeadStatus(
    leadId: string,
    payload: { nextStatus: CrmLeadStatus; reason?: string | null; nextFollowUpAt?: string | null }
  ): { readonly lead: CrmLeadDto } {
    const lead = this.leads.find((l) => l.id === leadId);
    if (!lead) throw new Error('CRM lead not found.');
    if (
      (payload.nextStatus === 'LOST' || payload.nextStatus === 'NOT_INTERESTED') &&
      (!payload.reason || payload.reason.trim().length < 5)
    ) {
      throw new Error('A closure reason (at least 5 characters) is mandatory for LOST or NOT_INTERESTED status.');
    }
    const nowIso = new Date().toISOString();
    const prev = lead.status;
    lead.status = payload.nextStatus;
    if (payload.nextStatus === 'LOST' || payload.nextStatus === 'NOT_INTERESTED') {
      lead.closureReason = payload.reason?.trim() || null;
      lead.nextFollowUpAt = null;
    } else if (payload.nextFollowUpAt !== undefined) {
      lead.nextFollowUpAt = payload.nextFollowUpAt;
    }
    lead.updatedAt = nowIso;
    lead.statusHistory.unshift({
      id: this.nextId(),
      leadId: lead.id,
      previousStatus: prev,
      nextStatus: payload.nextStatus,
      reason: payload.reason?.trim() || null,
      changedByUserId: DEV_PREVIEW_ADMIN_USER.id,
      changedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      createdAt: nowIso,
    });
    this.persistState();
    return { lead: this.toLeadDto(lead) };
  }

  logCrmFollowUp(
    leadId: string,
    payload: {
      channel: CrmFollowUpChannel;
      summary: string;
      outcome?: string | null;
      nextFollowUpAt?: string | null;
      nextAction?: string | null;
    }
  ): { readonly lead: CrmLeadDto; readonly followUp: CrmFollowUpDto } {
    const lead = this.leads.find((l) => l.id === leadId);
    if (!lead) throw new Error('CRM lead not found.');
    const nowIso = new Date().toISOString();
    const followUp: CrmFollowUpDto = {
      id: this.nextId(),
      leadId: lead.id,
      counselorUserId: DEV_PREVIEW_ADMIN_USER.id,
      counselorLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      channel: payload.channel,
      summary: payload.summary.trim(),
      outcome: payload.outcome?.trim() || null,
      nextFollowUpAt: payload.nextFollowUpAt || null,
      createdAt: nowIso,
    };
    lead.followUps.unshift(followUp);
    lead.lastContactedAt = nowIso;
    if (payload.nextFollowUpAt !== undefined) {
      lead.nextFollowUpAt = payload.nextFollowUpAt;
    }
    if (payload.nextAction !== undefined) {
      lead.nextAction = payload.nextAction?.trim() || null;
    }
    if (lead.status === 'NEW') {
      lead.status = 'CONTACTED';
    }
    lead.updatedAt = nowIso;
    this.persistState();
    return { lead: this.toLeadDto(lead), followUp };
  }

  convertCrmLeadToAdmission(
    leadId: string,
    payload: ConvertLeadToAdmissionPayload
  ): { readonly admission: AdmissionDto; readonly lead: CrmLeadDto } {
    const lead = this.leads.find((l) => l.id === leadId);
    if (!lead) throw new Error('CRM lead not found.');
    if (lead.convertedAdmissionId) {
      throw new Error('This lead has already been converted to an admission.');
    }

    const nowIso = new Date().toISOString();
    this.admSeq += 1;
    this.stuSeq += 1;
    const admId = this.nextId();
    const studentId = this.nextId();
    const admissionNumber = `EE-ADM-2026-${String(this.admSeq).padStart(4, '0')}`;
    const studentCode = `EE-STU-2026-${String(this.stuSeq).padStart(4, '0')}`;
    const onlineFee = payload.onlineFeeInr ?? null;
    const classroomOpted = payload.optionalClassroomOpted === true;
    const classroomFee = classroomOpted ? (payload.optionalClassroomFeeInr ?? null) : null;
    const discount = payload.discountInr ?? 0;
    const gross = (onlineFee ?? 0) + (classroomFee ?? 0);
    const netPayable = onlineFee !== null || classroomFee !== null ? Math.max(0, gross - discount) : null;
    const accessStatus = payload.digitalAccessStatus ?? 'PENDING_ACTIVATION';

    const admission: AdmissionDto = {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      id: admId,
      admissionNumber,
      studentId,
      studentCode,
      studentName: lead.fullName,
      studentMobile: lead.mobile,
      studentEmail: lead.email,
      sourceLeadId: lead.id,
      courseSlug: payload.courseSlug,
      courseTitle: payload.courseTitle,
      learningMode: payload.learningMode,
      batchCode: payload.batchCode?.trim() || null,
      campusLocation: payload.campusLocation?.trim() || null,
      onlineFeeInr: onlineFee,
      optionalClassroomOpted: classroomOpted,
      optionalClassroomFeeInr: classroomFee,
      discountInr: discount,
      netPayableInr: netPayable,
      paymentSummaryNote: payload.paymentSummaryNote?.trim() || null,
      admissionStatus: 'CONFIRMED',
      digitalAccessStatus: accessStatus,
      digitalAccessMonths: payload.digitalAccessMonths ?? null,
      remarks: payload.remarks?.trim() || null,
      admissionDate: nowIso.slice(0, 10),
      academicQualification: lead.qualification ?? null,
      admittedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      enrollment: {
        id: this.nextId(),
        enrollmentCode: `EE-ENR-2026-${String(this.admSeq).padStart(4, '0')}`,
        admissionId: admId,
        studentId,
        courseSlug: payload.courseSlug,
        courseTitle: payload.courseTitle,
        learningMode: payload.learningMode,
        batchCode: payload.batchCode?.trim() || null,
        digitalAccessStatus: accessStatus,
        accessValidUntil: payload.digitalAccessMonths
          ? new Date(Date.now() + payload.digitalAccessMonths * 30 * 86400 * 1000).toISOString()
          : null,
        createdAt: nowIso,
      },
    };

    this.admissions.unshift(admission);
    this.studentProfiles.set(studentId, {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      studentId,
      guardianName: null,
      guardianMobile: null,
      guardianRelation: null,
      address: lead.cityOrArea ?? null,
      status: 'ACTIVE',
      remarks: null,
      admissionDate: nowIso.slice(0, 10),
      academicQualification: lead.qualification ?? null,
      updatedByUserId: DEV_PREVIEW_ADMIN_USER.id,
      updatedAt: nowIso,
    });
    const prevStatus = lead.status;
    lead.status = 'CONVERTED';
    lead.convertedAdmissionId = admId;
    lead.nextFollowUpAt = null;
    lead.updatedAt = nowIso;
    lead.statusHistory.unshift({
      id: this.nextId(),
      leadId: lead.id,
      previousStatus: prevStatus,
      nextStatus: 'CONVERTED',
      reason: `Converted to admission ${admissionNumber}`,
      changedByUserId: DEV_PREVIEW_ADMIN_USER.id,
      changedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      createdAt: nowIso,
    });

    this.persistState();
    return { admission, lead: this.toLeadDto(lead) };
  }

  // ---------------------------------------------------------------------------
  // ADMISSIONS REGISTER
  // ---------------------------------------------------------------------------

  listAdmissions(params: ListAdmissionsParams = {}): PaginatedResponse<AdmissionDto> {
    let filtered = [...this.admissions];
    if (params.status) {
      filtered = filtered.filter((a) => a.admissionStatus === params.status);
    }
    if (params.digitalAccessStatus) {
      filtered = filtered.filter((a) => a.digitalAccessStatus === params.digitalAccessStatus);
    }
    if (params.learningMode) {
      filtered = filtered.filter((a) => a.learningMode === params.learningMode);
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter(
        (a) =>
          a.admissionNumber.toLowerCase().includes(q) ||
          a.studentCode.toLowerCase().includes(q) ||
          a.studentName.toLowerCase().includes(q) ||
          a.studentMobile.includes(q) ||
          a.courseTitle.toLowerCase().includes(q)
      );
    }
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const items = filtered.slice((page - 1) * pageSize, page * pageSize);
    return { items, page, pageSize, total, totalPages };
  }

  getAdmissionDetail(admissionId: string): { readonly admission: AdmissionDto } {
    const match = this.admissions.find((a) => a.id === admissionId);
    if (!match) throw new Error('Admission record not found.');
    return { admission: { ...match } };
  }

  updateAdmission(
    admissionId: string,
    patch: UpdateAdmissionPayload
  ): { readonly admission: AdmissionDto } {
    const idx = this.admissions.findIndex((a) => a.id === admissionId);
    if (idx === -1) throw new Error('Admission record not found.');
    const existing = this.admissions[idx]!;
    const onlineFee = patch.onlineFeeInr !== undefined ? patch.onlineFeeInr : existing.onlineFeeInr;
    const classroomOpted =
      patch.optionalClassroomOpted !== undefined
        ? patch.optionalClassroomOpted
        : existing.optionalClassroomOpted;
    const classroomFee = classroomOpted
      ? patch.optionalClassroomFeeInr !== undefined
        ? patch.optionalClassroomFeeInr
        : existing.optionalClassroomFeeInr
      : null;
    const discount = patch.discountInr !== undefined ? patch.discountInr : existing.discountInr;
    const gross = (onlineFee ?? 0) + (classroomFee ?? 0);
    const netPayable =
      onlineFee !== null || classroomFee !== null ? Math.max(0, gross - discount) : null;
    const nextAccessStatus = patch.digitalAccessStatus ?? existing.digitalAccessStatus;
    const nextBatch = patch.batchCode !== undefined ? patch.batchCode : existing.batchCode;
    const nextLearningMode = patch.learningMode ?? existing.learningMode;

    const nowIso = new Date().toISOString();
    const updated: AdmissionDto = {
      ...existing,
      learningMode: nextLearningMode,
      batchCode: nextBatch,
      campusLocation:
        patch.campusLocation !== undefined ? patch.campusLocation : existing.campusLocation,
      onlineFeeInr: onlineFee,
      optionalClassroomOpted: classroomOpted,
      optionalClassroomFeeInr: classroomFee,
      discountInr: discount,
      netPayableInr: netPayable,
      paymentSummaryNote:
        patch.paymentSummaryNote !== undefined
          ? patch.paymentSummaryNote
          : existing.paymentSummaryNote,
      admissionStatus: patch.admissionStatus ?? existing.admissionStatus,
      digitalAccessStatus: nextAccessStatus,
      digitalAccessMonths:
        patch.digitalAccessMonths !== undefined
          ? patch.digitalAccessMonths
          : existing.digitalAccessMonths,
      remarks: patch.remarks !== undefined ? patch.remarks : existing.remarks,
      registrationNo:
        patch.registrationNo !== undefined ? patch.registrationNo : existing.registrationNo,
      rollNo: patch.rollNo !== undefined ? patch.rollNo : existing.rollNo,
      admissionDate:
        patch.admissionDate !== undefined ? patch.admissionDate : existing.admissionDate,
      guardianName:
        patch.guardianName !== undefined ? patch.guardianName : existing.guardianName,
      guardianContact:
        patch.guardianContact !== undefined ? patch.guardianContact : existing.guardianContact,
      academicQualification:
        patch.academicQualification !== undefined
          ? patch.academicQualification
          : existing.academicQualification,
      batchTiming:
        patch.batchTiming !== undefined ? patch.batchTiming : existing.batchTiming,
      kitIssued: patch.kitIssued !== undefined ? patch.kitIssued : existing.kitIssued,
      kitIssuedDate:
        patch.kitIssuedDate !== undefined ? patch.kitIssuedDate : existing.kitIssuedDate,
      studyMaterialIssued:
        patch.studyMaterialIssued !== undefined
          ? patch.studyMaterialIssued
          : existing.studyMaterialIssued,
      studyMaterialIssuedDate:
        patch.studyMaterialIssuedDate !== undefined
          ? patch.studyMaterialIssuedDate
          : existing.studyMaterialIssuedDate,
      giftOffered:
        patch.giftOffered !== undefined ? patch.giftOffered : existing.giftOffered,
      giftNotes: patch.giftNotes !== undefined ? patch.giftNotes : existing.giftNotes,
      installmentsJson:
        patch.installmentsJson !== undefined
          ? patch.installmentsJson
          : existing.installmentsJson,
      moduleExamRecordsJson:
        patch.moduleExamRecordsJson !== undefined
          ? patch.moduleExamRecordsJson
          : existing.moduleExamRecordsJson,
      overallPercentage:
        patch.overallPercentage !== undefined
          ? patch.overallPercentage
          : existing.overallPercentage,
      finalGrade:
        patch.finalGrade !== undefined ? patch.finalGrade : existing.finalGrade,
      placementDetails:
        patch.placementDetails !== undefined
          ? patch.placementDetails
          : existing.placementDetails,
      studentPhotoUrl:
        patch.studentPhotoUrl !== undefined
          ? patch.studentPhotoUrl
          : existing.studentPhotoUrl,
      documentsJson:
        patch.documentsJson !== undefined ? patch.documentsJson : existing.documentsJson,
      updatedAt: nowIso,
      enrollment: existing.enrollment
        ? {
            ...existing.enrollment,
            learningMode: nextLearningMode,
            batchCode: nextBatch,
            digitalAccessStatus: nextAccessStatus,
          }
        : null,
    };

    this.admissions[idx] = updated;

    // Sync reconciled profile & vault fields to Student 360 profile + metadata
    const existingProfile = this.getOrCreateStudentProfile(existing.studentId);
    const nextGuardianContact =
      patch.guardianContact !== undefined
        ? patch.guardianContact
        : existingProfile.guardianContact ?? existingProfile.guardianMobile;
    this.studentProfiles.set(existing.studentId, {
      ...existingProfile,
      registrationNo: updated.registrationNo,
      rollNo: updated.rollNo,
      admissionDate: updated.admissionDate,
      guardianName:
        patch.guardianName !== undefined ? patch.guardianName : existingProfile.guardianName,
      guardianContact: nextGuardianContact,
      guardianMobile:
        patch.guardianContact !== undefined ? patch.guardianContact : existingProfile.guardianMobile,
      academicQualification: updated.academicQualification,
      batchTiming: updated.batchTiming,
      kitIssued: updated.kitIssued,
      kitIssuedDate: updated.kitIssuedDate,
      studyMaterialIssued: updated.studyMaterialIssued,
      studyMaterialIssuedDate: updated.studyMaterialIssuedDate,
      giftOffered: updated.giftOffered,
      giftNotes: updated.giftNotes,
      installmentsJson: updated.installmentsJson,
      moduleExamRecordsJson: updated.moduleExamRecordsJson,
      overallPercentage: updated.overallPercentage,
      finalGrade: updated.finalGrade,
      placementDetails: updated.placementDetails,
      studentPhotoUrl: updated.studentPhotoUrl,
      documentsJson: updated.documentsJson,
      status:
        updated.admissionStatus === 'ACTIVE' || updated.admissionStatus === 'CONFIRMED'
          ? 'ACTIVE'
          : updated.admissionStatus === 'COMPLETED'
            ? 'COMPLETED'
            : existingProfile.status,
      updatedByUserId: DEV_PREVIEW_ADMIN_USER.id,
      updatedAt: nowIso,
    });
    if (patch.academicQualification !== undefined) {
      const prevMeta = this.studentMeta.get(existing.studentId) ?? {
        dateOfBirth: existing.studentDateOfBirth ?? null,
        qualification: 'Graduate',
        cityOrArea: existing.studentAddress ?? 'Varanasi',
      };
      this.studentMeta.set(existing.studentId, {
        ...prevMeta,
        qualification: patch.academicQualification,
      });
    }

    this.persistState();
    return { admission: updated };
  }

  submitPublicAdmissionApplication(payload: {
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
    readonly supportingDocuments: readonly {
      readonly id?: string;
      readonly title: string;
      readonly documentType: 'MARKSHEET' | 'ADMISSION_FORM' | 'ACADEMIC_OTHER';
      readonly fileName: string;
      readonly mimeType: string;
      readonly dataUrl: string;
    }[];
    readonly remarks?: string | null;
    readonly utmSource?: string | null;
    readonly utmMedium?: string | null;
    readonly utmCampaign?: string | null;
  }): {
    readonly admission: AdmissionDto;
    readonly submittedAtIst: string;
  } {
    const now = new Date();
    const nowIso = now.toISOString();
    const admissionDate = nowIso.slice(0, 10);
    const submittedAtIst = `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(now)} IST`;

    this.admSeq += 1;
    const studentId = this.nextId();
    const admId = this.nextId();
    const enrollmentId = this.nextId();
    const seqStr = String(this.admSeq).padStart(4, '0');
    const studentCode = `EE-STU-2026-${seqStr}`;
    const admissionNumber = `EE-ADM-2026-${seqStr}`;
    const enrollmentCode = `EE-ENR-2026-${seqStr}`;

    const safeNameSlug =
      payload.studentName
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40) || 'PROFILE';
    const folderPath = `Empower-Private-Student-Docs/${studentCode}_${safeNameSlug}`;

    const docs = payload.supportingDocuments.map((doc, idx) => ({
      id: doc.id?.trim() || `doc-${this.admSeq}-${idx + 1}`,
      title: doc.title,
      documentType: doc.documentType,
      folderPath,
      url: doc.dataUrl,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      uploadedAt: nowIso,
      privateOnly: true as const,
    }));

    const matchedCourse = this.findPublicCourseByIdOrSlug(payload.courseSlug);
    const onlineFee = matchedCourse?.commercial.onlineCourseFeeInr ?? null;
    const classroomOpted = payload.learningMode !== 'Online';
    const classroomFee =
      classroomOpted
        ? (matchedCourse?.commercial.optionalClassroom?.totalClassroomFeeInr ?? null)
        : null;
    const gross = (onlineFee ?? 0) + (classroomFee ?? 0);
    const netPayable =
      onlineFee !== null || classroomFee !== null ? Math.max(0, gross) : null;
    const digitalAccessMonths = matchedCourse?.digitalAccess.totalAccessMonths ?? null;

    const composedRemarks = [
      '[ONLINE_ADMISSION_FORM]',
      `Gender: ${payload.gender}`,
      `Preferred Batch: ${payload.preferredBatchTiming}`,
      payload.remarks?.trim() ? `Applicant Note: ${payload.remarks.trim()}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    const enrollment: CourseEnrollmentDto = {
      id: enrollmentId,
      enrollmentCode,
      admissionId: admId,
      studentId,
      courseSlug: matchedCourse?.slug ?? payload.courseSlug,
      courseTitle: payload.courseTitle,
      learningMode: payload.learningMode,
      batchCode: null,
      digitalAccessStatus: 'PENDING_ACTIVATION',
      accessValidUntil: null,
      createdAt: nowIso,
    };

    const admission: AdmissionDto = {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      id: admId,
      admissionNumber,
      studentId,
      studentCode,
      studentName: payload.studentName,
      studentMobile: payload.mobile,
      studentEmail: payload.email,
      studentDateOfBirth: payload.dateOfBirth,
      studentGender: payload.gender,
      studentAddress: payload.residentialAddress,
      applicationSource: 'ONLINE_ADMISSION_FORM',
      sourceLeadId: null,
      courseSlug: matchedCourse?.slug ?? payload.courseSlug,
      courseTitle: payload.courseTitle,
      learningMode: payload.learningMode,
      batchCode: null,
      campusLocation: payload.learningMode === 'Online' ? 'Online LMS' : 'Varanasi Campus',
      onlineFeeInr: onlineFee,
      optionalClassroomOpted: classroomOpted,
      optionalClassroomFeeInr: classroomFee,
      discountInr: 0,
      netPayableInr: netPayable,
      paymentSummaryNote: 'Online Admission Application — Fee verification pending',
      admissionStatus: 'PROVISIONAL',
      digitalAccessStatus: 'PENDING_ACTIVATION',
      digitalAccessMonths,
      remarks: composedRemarks,
      admissionDate,
      guardianName: payload.guardianName,
      guardianContact: payload.guardianContact,
      academicQualification: payload.academicQualification,
      batchTiming: payload.preferredBatchTiming,
      studentPhotoUrl: payload.studentPhotoUrl,
      documentsJson: docs,
      admittedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      enrollment,
    };

    this.leadSeq += 1;
    const linkedLeadId = this.nextId();
    const linkedLead: InternalLead = {
      id: linkedLeadId,
      leadRef: `EE-LD-2026-${String(this.leadSeq).padStart(5, '0')}`,
      fullName: payload.studentName,
      mobile: payload.mobile.replace(/\D/g, '').slice(-10),
      email: payload.email,
      cityOrArea: payload.residentialAddress.slice(0, 140),
      qualification: payload.academicQualification,
      organizationName: null,
      courseSlug: matchedCourse?.slug ?? payload.courseSlug,
      courseTitle: payload.courseTitle,
      learningMode: payload.learningMode,
      source: 'WEBSITE_ADMISSION_FORM',
      sourceDetail: `Public Online Admission Form (${admissionNumber})`,
      utmSource: payload.utmSource ?? null,
      utmMedium: payload.utmMedium ?? null,
      utmCampaign: payload.utmCampaign ?? null,
      status: 'ADMISSION_IN_PROGRESS',
      priority: 'HOT',
      temperature: 'HOT',
      assignedCounselorId: DEV_PREVIEW_ADMIN_USER.id,
      assignedCounselorLabel: this.counselorLabel(DEV_PREVIEW_ADMIN_USER.id),
      nextFollowUpAt: null,
      nextAction: 'Verify admission documents and confirm fee payment',
      lastContactedAt: null,
      message: `Provisional Admission ${admissionNumber} · Preferred Batch: ${payload.preferredBatchTiming}`,
      remarks: payload.remarks?.trim() || null,
      closureReason: null,
      convertedAdmissionId: admId,
      createdAt: nowIso,
      updatedAt: nowIso,
      followUps: [],
      statusHistory: [],
    };
    this.leads.unshift(linkedLead);
    const linkedAdmission: AdmissionDto = {
      ...admission,
      sourceLeadId: linkedLeadId,
    };

    this.admissions.unshift(linkedAdmission);
    this.studentMeta.set(studentId, {
      dateOfBirth: payload.dateOfBirth,
      qualification: payload.academicQualification,
      cityOrArea: payload.residentialAddress.slice(0, 140),
    });
    this.studentProfiles.set(studentId, {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      studentId,
      guardianName: payload.guardianName,
      guardianContact: payload.guardianContact,
      guardianMobile: payload.guardianContact,
      guardianRelation: 'Guardian',
      address: payload.residentialAddress,
      status: 'ACTIVE',
      remarks: composedRemarks,
      admissionDate,
      academicQualification: payload.academicQualification,
      batchTiming: payload.preferredBatchTiming,
      studentPhotoUrl: payload.studentPhotoUrl,
      documentsJson: docs,
      updatedByUserId: null,
      updatedAt: nowIso,
    });

    this.persistState();
    return { admission: linkedAdmission, submittedAtIst };
  }

  enrollExistingStudent(
    payload: EnrollExistingStudentPayload
  ): { readonly admission: AdmissionDto; readonly enrollment: CourseEnrollmentDto | null } {
    const studentQuery = payload.studentId.trim().toLowerCase();
    const primaryAdm = this.admissions.find(
      (a) =>
        a.studentId.toLowerCase() === studentQuery ||
        a.studentCode.toLowerCase() === studentQuery
    );
    if (!primaryAdm) {
      throw Object.assign(new Error('Existing student profile was not found.'), {
        status: 404,
        code: 'STUDENT_NOT_FOUND',
      });
    }

    const course = this.findPublicCourseByIdOrSlug(payload.courseId);
    if (!course) {
      throw Object.assign(
        new Error('Selected course was not found in the Central Course Master.'),
        { status: 404, code: 'COURSE_NOT_FOUND' }
      );
    }

    const alreadyEnrolled = this.admissions.some(
      (a) =>
        a.studentId === primaryAdm.studentId &&
        a.admissionStatus !== 'CANCELLED' &&
        a.digitalAccessStatus !== 'REVOKED' &&
        this.matchesCourseEnrollment(a.courseSlug, course)
    );
    if (alreadyEnrolled) {
      throw Object.assign(
        new Error(
          `${primaryAdm.studentName} already holds an active enrollment for ${course.name}.`
        ),
        { status: 409, code: 'ALREADY_ENROLLED_IN_COURSE' }
      );
    }

    let selectedBatch: InternalAcademicBatch | null = null;
    if (payload.batchId && payload.batchId.trim()) {
      const batchQuery = payload.batchId.trim().toLowerCase();
      const batch = this.batches.find(
        (b) => b.id.toLowerCase() === batchQuery || b.batchCode.toLowerCase() === batchQuery
      );
      if (!batch) {
        throw Object.assign(new Error('Selected training batch was not found.'), {
          status: 404,
          code: 'BATCH_NOT_FOUND',
        });
      }
      if (batch.enrolledCount >= batch.maxCapacity) {
        throw Object.assign(
          new Error(`Batch ${batch.batchCode} has already reached maximum capacity.`),
          { status: 409, code: 'BATCH_CAPACITY_FULL' }
        );
      }
      const alreadyInBatch = this.batchAssignments.some(
        (ba) =>
          ba.batchId === batch.id &&
          ba.studentId === primaryAdm.studentId &&
          ba.status === 'ACTIVE'
      );
      if (alreadyInBatch) {
        throw Object.assign(
          new Error(
            `${primaryAdm.studentName} is already actively assigned to batch ${batch.batchCode}.`
          ),
          { status: 409, code: 'ALREADY_ASSIGNED_TO_BATCH' }
        );
      }
      selectedBatch = batch;
    }

    const modeMap: Record<string, 'Online' | 'Classroom' | 'Hybrid'> = {
      ONLINE: 'Online',
      Online: 'Online',
      CLASSROOM: 'Classroom',
      Classroom: 'Classroom',
      HYBRID: 'Hybrid',
      Hybrid: 'Hybrid',
    };
    const normalizedMode = modeMap[payload.learningMode] ?? 'Online';

    const nowIso = new Date().toISOString();
    this.admSeq += 1;
    const admId = this.nextId();
    const enrollmentId = this.nextId();
    const admissionNumber = `EE-ADM-2026-${String(this.admSeq).padStart(4, '0')}`;
    const enrollmentCode = `EE-ENR-2026-${String(this.admSeq).padStart(4, '0')}`;
    const onlineFee = payload.onlineFeeInr ?? null;
    const classroomOpted = payload.optionalClassroomOpted === true;
    const classroomFee = classroomOpted ? (payload.optionalClassroomFeeInr ?? null) : null;
    const discount = payload.discountInr ?? 0;
    const gross = (onlineFee ?? 0) + (classroomFee ?? 0);
    const netPayable =
      onlineFee !== null || classroomFee !== null ? Math.max(0, gross - discount) : null;
    const accessStatus = payload.digitalAccessStatus ?? 'ACTIVE';
    const accessMonths = payload.digitalAccessMonths ?? null;
    const accessValidUntil =
      accessMonths !== null
        ? new Date(Date.now() + accessMonths * 30 * 86400 * 1000).toISOString()
        : null;
    const resolvedTitle = payload.courseTitle?.trim() || course.name;

    const enrollment: CourseEnrollmentDto = {
      id: enrollmentId,
      enrollmentCode,
      admissionId: admId,
      studentId: primaryAdm.studentId,
      courseSlug: course.slug,
      courseTitle: resolvedTitle,
      learningMode: normalizedMode,
      batchCode: selectedBatch ? selectedBatch.batchCode : null,
      digitalAccessStatus: accessStatus,
      accessValidUntil,
      createdAt: nowIso,
    };

    const existingProfile = this.getOrCreateStudentProfile(primaryAdm.studentId);
    const admission: AdmissionDto = {
      ...DEFAULT_RECONCILED_REGISTER_FIELDS,
      id: admId,
      admissionNumber,
      studentId: primaryAdm.studentId,
      studentCode: primaryAdm.studentCode,
      studentName: primaryAdm.studentName,
      studentMobile: primaryAdm.studentMobile,
      studentEmail: primaryAdm.studentEmail,
      sourceLeadId: null,
      courseSlug: course.slug,
      courseTitle: resolvedTitle,
      learningMode: normalizedMode,
      batchCode: selectedBatch ? selectedBatch.batchCode : null,
      campusLocation: payload.campusLocation?.trim() || null,
      onlineFeeInr: onlineFee,
      optionalClassroomOpted: classroomOpted,
      optionalClassroomFeeInr: classroomFee,
      discountInr: discount,
      netPayableInr: netPayable,
      paymentSummaryNote: payload.paymentSummaryNote?.trim() || null,
      admissionStatus: 'CONFIRMED',
      digitalAccessStatus: accessStatus,
      digitalAccessMonths: accessMonths,
      remarks: payload.remarks?.trim() || null,
      admissionDate: nowIso.slice(0, 10),
      guardianName: existingProfile.guardianName,
      guardianContact: existingProfile.guardianContact ?? existingProfile.guardianMobile,
      academicQualification: existingProfile.academicQualification,
      studentPhotoUrl: existingProfile.studentPhotoUrl,
      documentsJson: existingProfile.documentsJson,
      admittedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      enrollment,
    };

    this.admissions.unshift(admission);

    if (selectedBatch) {
      selectedBatch.enrolledCount += 1;
      this.batchAssignments.push({
        assignmentId: this.nextId(),
        batchId: selectedBatch.id,
        studentId: primaryAdm.studentId,
        enrollmentId,
        assignedDate: nowIso.slice(0, 10),
        status: 'ACTIVE',
        transferNote: null,
      });
    }

    this.persistState();
    return { admission, enrollment };
  }

  // ---------------------------------------------------------------------------
  // PHASE 4.0 — STUDENT MANAGEMENT, FEES, RECEIPTS, REFUNDS & OFFICE FINANCE
  // ---------------------------------------------------------------------------

  private getOrCreateStudentProfile(studentId: string): StudentProfileDto {
    const existing = this.studentProfiles.get(studentId);
    if (existing) {
      return {
        ...DEFAULT_RECONCILED_REGISTER_FIELDS,
        ...existing,
      };
    }
    return {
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
    };
  }

  private buildStudentSummary(studentId: string): StudentSummaryDto | null {
    const adms = this.admissions.filter((a) => a.studentId === studentId);
    const primary = adms[0];
    if (!primary) return null;
    const profile = this.getOrCreateStudentProfile(studentId);
    const meta = this.studentMeta.get(studentId);
    const plans = this.feePlans.filter((p) => p.studentId === studentId);
    return {
      id: studentId,
      studentCode: primary.studentCode,
      fullName: primary.studentName,
      mobile: primary.studentMobile,
      email: primary.studentEmail,
      dateOfBirth: meta?.dateOfBirth ?? null,
      cityOrArea: meta ? meta.cityOrArea : (primary.campusLocation ?? 'Varanasi'),
      qualification: meta ? meta.qualification : 'Graduate',
      status: profile.status,
      guardianName: profile.guardianName,
      guardianMobile: profile.guardianMobile,
      enrollmentCount: adms.filter((a) => a.enrollment !== null).length,
      totalNetPayableInr: plans.reduce((sum, p) => sum + p.netPayableInr, 0),
      totalPaidInr: plans.reduce((sum, p) => sum + p.paidAmountInr, 0),
      totalBalanceDueInr: plans.reduce((sum, p) => sum + p.balanceDueInr, 0),
      createdAt: primary.createdAt,
      updatedAt: profile.updatedAt ?? primary.updatedAt,
    };
  }

  listStudents(params: ListStudentsParams = {}): PaginatedResponse<StudentSummaryDto> {
    const uniqueStudentIds = Array.from(new Set(this.admissions.map((a) => a.studentId)));
    const search = params.search?.trim().toLowerCase() ?? '';
    const items = uniqueStudentIds
      .map((id) => this.buildStudentSummary(id)!)
      .filter((s) => {
        if (params.status && s.status !== params.status) return false;
        if (search) {
          return (
            s.studentCode.toLowerCase().includes(search) ||
            s.fullName.toLowerCase().includes(search) ||
            s.mobile.includes(search) ||
            (s.email ?? '').toLowerCase().includes(search) ||
            (s.guardianName ?? '').toLowerCase().includes(search)
          );
        }
        return true;
      });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return {
      items: items.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total,
      totalPages,
    };
  }

  getStudent360(studentId: string): Student360Dto {
    const resolvedId = this.resolveCanonicalStudentId(studentId);
    const summary = this.buildStudentSummary(resolvedId);
    if (!summary) throw new Error('Student record not found.');
    const profile = this.getOrCreateStudentProfile(resolvedId);
    const enrollments: StudentEnrollmentSummaryDto[] = this.admissions
      .filter((a) => a.studentId === resolvedId && a.enrollment !== null)
      .map((a) => ({
        id: a.enrollment!.id,
        enrollmentCode: a.enrollment!.enrollmentCode,
        admissionId: a.id,
        admissionNumber: a.admissionNumber,
        admissionStatus: a.admissionStatus,
        courseId: null,
        courseSlug: a.enrollment!.courseSlug,
        courseTitle: a.enrollment!.courseTitle,
        learningMode: a.enrollment!.learningMode,
        batchCode: a.enrollment!.batchCode,
        digitalAccessStatus: a.enrollment!.digitalAccessStatus,
        accessValidUntil: a.enrollment!.accessValidUntil,
        createdAt: a.enrollment!.createdAt,
      }));
    return {
      student: summary,
      profile,
      enrollments,
      feePlans: this.feePlans.filter((p) => p.studentId === studentId),
      receipts: this.receipts.filter((r) => r.studentId === studentId),
      refunds: this.refunds.filter((r) => r.studentId === studentId),
    };
  }

  updateStudentProfile(
    studentId: string,
    payload: UpdateStudentProfilePayload
  ): Student360Dto {
    const existing = this.getOrCreateStudentProfile(studentId);
    const nowIso = new Date().toISOString();

    if (
      payload.fullName !== undefined ||
      payload.mobile !== undefined ||
      payload.email !== undefined
    ) {
      const nextName = payload.fullName?.trim();
      const nextMobile = payload.mobile
        ? payload.mobile.replace(/\D/g, '').slice(-10)
        : undefined;
      this.admissions = this.admissions.map((a) =>
        a.studentId === studentId
          ? {
              ...a,
              studentName: nextName ?? a.studentName,
              studentMobile: nextMobile ?? a.studentMobile,
              studentEmail: payload.email !== undefined ? payload.email : a.studentEmail,
              updatedAt: nowIso,
            }
          : a
      );
      if (nextName) {
        this.feePlans = this.feePlans.map((p) =>
          p.studentId === studentId ? { ...p, studentName: nextName } : p
        );
        this.receipts = this.receipts.map((r) =>
          r.studentId === studentId ? { ...r, studentName: nextName } : r
        );
        this.refunds = this.refunds.map((r) =>
          r.studentId === studentId ? { ...r, studentName: nextName } : r
        );
      }
    }

    if (
      payload.dateOfBirth !== undefined ||
      payload.qualification !== undefined ||
      payload.academicQualification !== undefined ||
      payload.cityOrArea !== undefined
    ) {
      const prevMeta = this.studentMeta.get(studentId) ?? {
        dateOfBirth: null,
        qualification: 'Graduate',
        cityOrArea: 'Varanasi',
      };
      const resolvedQualification =
        payload.academicQualification !== undefined
          ? payload.academicQualification
          : payload.qualification !== undefined
            ? payload.qualification
            : prevMeta.qualification;
      this.studentMeta.set(studentId, {
        dateOfBirth:
          payload.dateOfBirth !== undefined ? payload.dateOfBirth : prevMeta.dateOfBirth,
        qualification: resolvedQualification,
        cityOrArea:
          payload.cityOrArea !== undefined ? payload.cityOrArea : prevMeta.cityOrArea,
      });
    }

    const nextGuardianMobile =
      payload.guardianMobile !== undefined
        ? payload.guardianMobile
        : payload.guardianContact !== undefined
          ? payload.guardianContact
          : existing.guardianMobile;
    const nextGuardianContact =
      payload.guardianContact !== undefined
        ? payload.guardianContact
        : payload.guardianMobile !== undefined
          ? payload.guardianMobile
          : existing.guardianContact ?? existing.guardianMobile;
    const nextAcademicQualification =
      payload.academicQualification !== undefined
        ? payload.academicQualification
        : payload.qualification !== undefined
          ? payload.qualification
          : existing.academicQualification;

    const updated: StudentProfileDto = {
      ...existing,
      guardianName:
        payload.guardianName !== undefined ? payload.guardianName : existing.guardianName,
      guardianMobile: nextGuardianMobile,
      guardianContact: nextGuardianContact,
      guardianRelation:
        payload.guardianRelation !== undefined
          ? payload.guardianRelation
          : existing.guardianRelation,
      address: payload.address !== undefined ? payload.address : existing.address,
      status: payload.status ?? existing.status,
      remarks: payload.remarks !== undefined ? payload.remarks : existing.remarks,
      registrationNo:
        payload.registrationNo !== undefined
          ? payload.registrationNo
          : existing.registrationNo,
      rollNo: payload.rollNo !== undefined ? payload.rollNo : existing.rollNo,
      admissionDate:
        payload.admissionDate !== undefined
          ? payload.admissionDate
          : existing.admissionDate,
      academicQualification: nextAcademicQualification,
      batchTiming:
        payload.batchTiming !== undefined ? payload.batchTiming : existing.batchTiming,
      kitIssued: payload.kitIssued !== undefined ? payload.kitIssued : existing.kitIssued,
      kitIssuedDate:
        payload.kitIssuedDate !== undefined
          ? payload.kitIssuedDate
          : existing.kitIssuedDate,
      studyMaterialIssued:
        payload.studyMaterialIssued !== undefined
          ? payload.studyMaterialIssued
          : existing.studyMaterialIssued,
      studyMaterialIssuedDate:
        payload.studyMaterialIssuedDate !== undefined
          ? payload.studyMaterialIssuedDate
          : existing.studyMaterialIssuedDate,
      giftOffered:
        payload.giftOffered !== undefined ? payload.giftOffered : existing.giftOffered,
      giftNotes: payload.giftNotes !== undefined ? payload.giftNotes : existing.giftNotes,
      installmentsJson:
        payload.installmentsJson !== undefined
          ? payload.installmentsJson
          : existing.installmentsJson,
      moduleExamRecordsJson:
        payload.moduleExamRecordsJson !== undefined
          ? payload.moduleExamRecordsJson
          : existing.moduleExamRecordsJson,
      overallPercentage:
        payload.overallPercentage !== undefined
          ? payload.overallPercentage
          : existing.overallPercentage,
      finalGrade:
        payload.finalGrade !== undefined ? payload.finalGrade : existing.finalGrade,
      placementDetails:
        payload.placementDetails !== undefined
          ? payload.placementDetails
          : existing.placementDetails,
      studentPhotoUrl:
        payload.studentPhotoUrl !== undefined
          ? payload.studentPhotoUrl
          : existing.studentPhotoUrl,
      documentsJson:
        payload.documentsJson !== undefined
          ? payload.documentsJson
          : existing.documentsJson,
      updatedByUserId: DEV_PREVIEW_ADMIN_USER.id,
      updatedAt: nowIso,
    };
    this.studentProfiles.set(studentId, updated);

    // Cross-sync reconciled fields onto matching admissions for this student
    this.admissions = this.admissions.map((a) =>
      a.studentId === studentId
        ? {
            ...a,
            registrationNo: updated.registrationNo,
            rollNo: updated.rollNo,
            admissionDate: updated.admissionDate,
            guardianName: updated.guardianName,
            guardianContact: updated.guardianContact,
            academicQualification: updated.academicQualification,
            batchTiming: updated.batchTiming,
            kitIssued: updated.kitIssued,
            kitIssuedDate: updated.kitIssuedDate,
            studyMaterialIssued: updated.studyMaterialIssued,
            studyMaterialIssuedDate: updated.studyMaterialIssuedDate,
            giftOffered: updated.giftOffered,
            giftNotes: updated.giftNotes,
            installmentsJson: updated.installmentsJson,
            moduleExamRecordsJson: updated.moduleExamRecordsJson,
            overallPercentage: updated.overallPercentage,
            finalGrade: updated.finalGrade,
            placementDetails: updated.placementDetails,
            studentPhotoUrl: updated.studentPhotoUrl,
            documentsJson: updated.documentsJson,
            updatedAt: nowIso,
          }
        : a
    );

    this.persistState();
    return this.getStudent360(studentId);
  }

  getFinanceSummary(month?: string): { readonly summary: FinanceSummaryKpisDto } {
    const now = new Date();
    const label =
      month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
        ? month
        : `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const [targetYear, targetMonth] = label.split('-').map(Number);

    const isSameMonth = (iso: string) => {
      const d = new Date(iso);
      return d.getUTCFullYear() === targetYear && d.getUTCMonth() + 1 === targetMonth;
    };

    const activeReceipts = this.receipts.filter((r) => !r.isVoided);
    const totalCollectionsInr = activeReceipts.reduce((s, r) => s + r.amountInr, 0);
    const totalRefundsInr = this.refunds.reduce((s, r) => s + r.amountInr, 0);
    const netCollectionsInr = totalCollectionsInr - totalRefundsInr;
    const outstandingDuesInr = this.feePlans
      .filter((p) => p.status !== 'REFUNDED')
      .reduce((s, p) => s + p.balanceDueInr, 0);
    const overdueDuesInr = this.feePlans.reduce(
      (sum, p) =>
        sum +
        p.installments
          .filter((i) => i.status === 'OVERDUE')
          .reduce((acc, i) => acc + i.remainingAmountInr, 0),
      0
    );
    const monthlyRevenueInr =
      activeReceipts
        .filter((r) => isSameMonth(r.paymentDate))
        .reduce((s, r) => s + r.amountInr, 0) -
      this.refunds.filter((r) => isSameMonth(r.refundedAt)).reduce((s, r) => s + r.amountInr, 0);
    const approvedExpensesInr = this.expenses
      .filter((e) => e.approvalStatus === 'APPROVED')
      .reduce((s, e) => s + e.amountInr, 0);
    const pendingExpensesInr = this.expenses
      .filter((e) => e.approvalStatus === 'PENDING')
      .reduce((s, e) => s + e.amountInr, 0);
    const monthlyApprovedExpensesInr = this.expenses
      .filter((e) => e.approvalStatus === 'APPROVED' && isSameMonth(e.expenseDate))
      .reduce((s, e) => s + e.amountInr, 0);

    const cashCollectedInr = activeReceipts
      .filter((r) => r.paymentMode === 'CASH')
      .reduce((s, r) => s + r.amountInr, 0);
    const nonCashCollectedInr = activeReceipts
      .filter((r) => r.paymentMode !== 'CASH')
      .reduce((s, r) => s + r.amountInr, 0);
    const cashRefundsInr = this.refunds
      .filter((r) => r.refundMode === 'CASH')
      .reduce((s, r) => s + r.amountInr, 0);
    const nonCashRefundsInr = this.refunds
      .filter((r) => r.refundMode !== 'CASH')
      .reduce((s, r) => s + r.amountInr, 0);
    const cashApprovedExpensesInr = this.expenses
      .filter((e) => e.approvalStatus === 'APPROVED' && e.paymentMode === 'CASH')
      .reduce((s, e) => s + e.amountInr, 0);
    const nonCashApprovedExpensesInr = this.expenses
      .filter((e) => e.approvalStatus === 'APPROVED' && e.paymentMode !== 'CASH')
      .reduce((s, e) => s + e.amountInr, 0);
    const totalBankDepositsInr = this.bankDeposits.reduce((s, d) => s + d.amountInr, 0);
    const cashInHandInr =
      cashCollectedInr - cashRefundsInr - cashApprovedExpensesInr - totalBankDepositsInr;
    const bankBalanceInr =
      nonCashCollectedInr - nonCashRefundsInr + totalBankDepositsInr - nonCashApprovedExpensesInr;

    const modeMap = new Map<PaymentMode, { totalInr: number; count: number }>();
    for (const m of PAYMENT_MODES) modeMap.set(m, { totalInr: 0, count: 0 });
    for (const r of activeReceipts) {
      const entry = modeMap.get(r.paymentMode)!;
      entry.totalInr += r.amountInr;
      entry.count += 1;
    }

    return {
      summary: {
        month: label,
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
        activeFeePlansCount: this.feePlans.filter((p) => p.status !== 'REFUNDED').length,
        paidFeePlansCount: this.feePlans.filter((p) => p.status === 'PAID').length,
        overdueFeePlansCount: this.feePlans.filter((p) => p.status === 'OVERDUE').length,
        totalReceiptsCount: activeReceipts.length,
        modeBreakdown: PAYMENT_MODES.map((m) => ({
          paymentMode: m,
          totalInr: modeMap.get(m)!.totalInr,
          count: modeMap.get(m)!.count,
        })),
      },
    };
  }

  listFeePlans(params: ListFeePlansParams = {}): PaginatedResponse<StudentFeePlanDto> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = this.feePlans.filter((p) => {
      if (params.studentId && p.studentId !== params.studentId) return false;
      if (params.status && p.status !== params.status) return false;
      if (params.planType && p.planType !== params.planType) return false;
      if (search) {
        return (
          p.studentName.toLowerCase().includes(search) ||
          p.studentCode.toLowerCase().includes(search) ||
          p.enrollmentCode.toLowerCase().includes(search) ||
          p.courseTitle.toLowerCase().includes(search)
        );
      }
      return true;
    });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total,
      totalPages,
    };
  }

  getFeePlanDetail(feePlanId: string): { readonly feePlan: StudentFeePlanDto } {
    const match = this.feePlans.find((p) => p.id === feePlanId);
    if (!match) throw new Error('Fee plan not found.');
    return { feePlan: match };
  }

  createFeePlan(payload: CreateFeePlanPayload): { readonly feePlan: StudentFeePlanDto } {
    const adm = this.admissions.find((a) => a.enrollment?.id === payload.enrollmentId);
    if (!adm || !adm.enrollment) {
      throw new Error('Course enrollment not found for fee plan.');
    }
    if (this.feePlans.some((p) => p.enrollmentId === payload.enrollmentId)) {
      throw new Error('A fee plan already exists for this course enrollment.');
    }
    const classroomFee = payload.optionalClassroomOpted ? payload.optionalClassroomFeeInr : 0;
    const grossFeeInr = payload.onlineFeeInr + classroomFee;
    const netPayableInr = grossFeeInr - payload.discountInr;
    if (netPayableInr < 0) {
      throw new Error('Discount cannot exceed gross fee.');
    }
    const planId = this.nextId();
    const nowIso = new Date().toISOString();
    const installments: FeeInstallmentDto[] = (payload.installments ?? []).map((inst, idx) => ({
      id: this.nextId(),
      feePlanId: planId,
      installmentNumber: inst.installmentNumber ?? idx + 1,
      dueDate: new Date(inst.dueDate).toISOString(),
      amountInr: inst.amountInr,
      paidAmountInr: 0,
      remainingAmountInr: inst.amountInr,
      status: 'UPCOMING',
      remarks: inst.remarks ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));

    if (payload.planType === 'INSTALLMENT') {
      const sum = installments.reduce((acc, i) => acc + i.amountInr, 0);
      if (sum !== netPayableInr) {
        throw new Error(
          `Installment total (INR ${sum}) must exactly equal net payable (INR ${netPayableInr}).`
        );
      }
    }

    const created: StudentFeePlanDto = {
      id: planId,
      enrollmentId: adm.enrollment.id,
      enrollmentCode: adm.enrollment.enrollmentCode,
      studentId: adm.studentId,
      studentCode: adm.studentCode,
      studentName: adm.studentName,
      courseId: payload.courseId ?? null,
      courseTitle: adm.courseTitle,
      onlineFeeInr: payload.onlineFeeInr,
      optionalClassroomOpted: payload.optionalClassroomOpted,
      optionalClassroomFeeInr: classroomFee,
      grossFeeInr,
      discountInr: payload.discountInr,
      netPayableInr,
      paidAmountInr: 0,
      balanceDueInr: netPayableInr,
      planType: payload.planType,
      status: netPayableInr === 0 ? 'PAID' : 'PENDING',
      notes: payload.notes ?? null,
      installments,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.feePlans = [created, ...this.feePlans];
    this.persistState();
    return { feePlan: created };
  }

  updateFeePlan(
    feePlanId: string,
    payload: UpdateFeePlanPayload
  ): { readonly feePlan: StudentFeePlanDto } {
    const idx = this.feePlans.findIndex((p) => p.id === feePlanId);
    if (idx === -1) throw new Error('Fee plan not found.');
    const existing = this.feePlans[idx]!;

    const nextOnlineFee = payload.onlineFeeInr ?? existing.onlineFeeInr;
    const nextClassroomOpted =
      payload.optionalClassroomOpted !== undefined
        ? payload.optionalClassroomOpted
        : existing.optionalClassroomOpted;
    const nextClassroomFee = nextClassroomOpted
      ? (payload.optionalClassroomFeeInr ?? existing.optionalClassroomFeeInr)
      : 0;
    const nextDiscount = payload.discountInr ?? existing.discountInr;
    const grossFeeInr = nextOnlineFee + nextClassroomFee;
    if (nextDiscount > grossFeeInr) {
      throw new Error('Discount cannot exceed gross fee.');
    }
    const netPayableInr = grossFeeInr - nextDiscount;
    if (netPayableInr < existing.paidAmountInr) {
      throw Object.assign(
        new Error(
          `Updated net payable (INR ${netPayableInr}) cannot be lower than already collected payments (INR ${existing.paidAmountInr}).`
        ),
        { status: 409, code: 'NET_PAYABLE_BELOW_PAID' }
      );
    }

    const nextPlanType = payload.planType ?? existing.planType;
    const nowIso = new Date().toISOString();
    let nextInstallments = existing.installments;

    if (payload.installments !== undefined) {
      const hasCollected = existing.installments.some((i) => i.paidAmountInr > 0);
      if (hasCollected) {
        throw Object.assign(
          new Error(
            'Cannot replace installment schedule after installment payments have been collected.'
          ),
          { status: 409, code: 'INSTALLMENTS_ALREADY_COLLECTED' }
        );
      }
      const mapped: FeeInstallmentDto[] = payload.installments.map((inst, iIdx) => ({
        id: this.nextId(),
        feePlanId: existing.id,
        installmentNumber: inst.installmentNumber ?? iIdx + 1,
        dueDate: new Date(inst.dueDate).toISOString(),
        amountInr: inst.amountInr,
        paidAmountInr: 0,
        remainingAmountInr: inst.amountInr,
        status: 'UPCOMING',
        remarks: inst.remarks ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      }));
      if (nextPlanType === 'INSTALLMENT') {
        const sum = mapped.reduce((acc, item) => acc + item.amountInr, 0);
        if (sum !== netPayableInr) {
          throw new Error(
            `Installment total (INR ${sum}) must exactly equal net payable (INR ${netPayableInr}).`
          );
        }
      }
      nextInstallments = mapped;
    }

    const balanceDueInr = netPayableInr - existing.paidAmountInr;
    const status =
      balanceDueInr === 0 ? 'PAID' : existing.paidAmountInr > 0 ? 'PARTIAL' : 'PENDING';

    const updated: StudentFeePlanDto = {
      ...existing,
      onlineFeeInr: nextOnlineFee,
      optionalClassroomOpted: nextClassroomOpted,
      optionalClassroomFeeInr: nextClassroomFee,
      grossFeeInr,
      discountInr: nextDiscount,
      netPayableInr,
      balanceDueInr,
      planType: nextPlanType,
      status,
      notes: payload.notes !== undefined ? payload.notes : existing.notes,
      installments: nextInstallments,
      updatedAt: nowIso,
    };

    this.feePlans[idx] = updated;
    this.persistState();
    return { feePlan: updated };
  }

  recordFeePayment(payload: RecordFeePaymentPayload): {
    readonly receipt: FeePaymentReceiptDto;
    readonly feePlan: StudentFeePlanDto;
    readonly deduplicated: boolean;
  } {
    const idx = this.feePlans.findIndex((p) => p.id === payload.feePlanId);
    if (idx === -1) throw new Error('Fee plan not found.');
    const plan = this.feePlans[idx]!;
    if (payload.amountInr <= 0 || payload.amountInr > plan.balanceDueInr) {
      throw new Error(
        `Payment amount (INR ${payload.amountInr}) must be between 1 and balance due (INR ${plan.balanceDueInr}).`
      );
    }

    const nowIso = new Date().toISOString();
    const updatedInstallments = plan.installments.map((inst) => {
      if (payload.installmentId && inst.id === payload.installmentId) {
        if (payload.amountInr > inst.remainingAmountInr) {
          throw new Error(
            `Payment exceeds installment remaining balance (INR ${inst.remainingAmountInr}).`
          );
        }
        const nextPaid = inst.paidAmountInr + payload.amountInr;
        const rem = Math.max(0, inst.amountInr - nextPaid);
        return {
          ...inst,
          paidAmountInr: nextPaid,
          remainingAmountInr: rem,
          status: rem === 0 ? ('PAID' as const) : inst.status,
          updatedAt: nowIso,
        };
      }
      return inst;
    });

    const nextPaid = plan.paidAmountInr + payload.amountInr;
    const nextBalance = plan.netPayableInr - nextPaid;
    const updatedPlan: StudentFeePlanDto = {
      ...plan,
      paidAmountInr: nextPaid,
      balanceDueInr: nextBalance,
      status: nextBalance === 0 ? 'PAID' : 'PARTIAL',
      installments: updatedInstallments,
      updatedAt: nowIso,
    };

    this.rcpSeq += 1;
    const year = new Date().getUTCFullYear();
    const receipt: FeePaymentReceiptDto = {
      id: this.nextId(),
      receiptNumber: `RCP-${year}-${String(this.rcpSeq).padStart(5, '0')}`,
      feePlanId: plan.id,
      installmentId: payload.installmentId ?? null,
      studentId: plan.studentId,
      studentCode: plan.studentCode,
      studentName: plan.studentName,
      courseTitle: plan.courseTitle,
      feeComponent: payload.feeComponent ?? 'COMBINED',
      amountInr: payload.amountInr,
      paymentMode: payload.paymentMode,
      transactionRef: payload.transactionRef ?? null,
      bankName: payload.bankName?.trim() || null,
      depositDate: payload.depositDate || null,
      paymentDate: payload.paymentDate ? new Date(payload.paymentDate).toISOString() : nowIso,
      remarks: payload.remarks ?? null,
      recordedBy: DEV_PREVIEW_ADMIN_USER.id,
      recordedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      refundedAmountInr: 0,
      isVoided: false,
      voidReason: null,
      supersededByReceiptNumber: null,
      replacesReceiptNumber: null,
      createdAt: nowIso,
    };

    this.feePlans[idx] = updatedPlan;
    this.receipts = [receipt, ...this.receipts];
    this.persistState();
    return { receipt, feePlan: updatedPlan, deduplicated: false };
  }

  voidAndReissueReceipt(
    paymentId: string,
    payload: VoidAndReissueReceiptPayload
  ): {
    readonly voidedReceipt: FeePaymentReceiptDto;
    readonly replacementReceipt: FeePaymentReceiptDto;
    readonly feePlan: StudentFeePlanDto;
  } {
    const rcpIdx = this.receipts.findIndex((r) => r.id === paymentId);
    if (rcpIdx === -1) throw new Error('Receipt not found.');
    const original = this.receipts[rcpIdx]!;
    if (original.isVoided) {
      throw Object.assign(
        new Error(`Receipt ${original.receiptNumber} has already been voided and re-issued.`),
        { status: 409, code: 'RECEIPT_ALREADY_VOIDED' }
      );
    }
    if (original.refundedAmountInr > 0) {
      throw Object.assign(
        new Error(
          `Receipt ${original.receiptNumber} has existing refunds and cannot be voided.`
        ),
        { status: 409, code: 'RECEIPT_HAS_REFUNDS' }
      );
    }

    const planIdx = this.feePlans.findIndex((p) => p.id === original.feePlanId);
    if (planIdx === -1) throw new Error('Fee plan not found.');
    const plan = this.feePlans[planIdx]!;

    const basePaid = Math.max(0, plan.paidAmountInr - original.amountInr);
    const maxCollectible = plan.netPayableInr - basePaid;
    if (payload.amountInr <= 0 || payload.amountInr > maxCollectible) {
      throw new Error(
        `Replacement payment (INR ${payload.amountInr}) must be between 1 and available balance due (INR ${maxCollectible}).`
      );
    }

    const nowIso = new Date().toISOString();
    const targetInstallmentId =
      payload.installmentId !== undefined ? payload.installmentId : original.installmentId;

    const updatedInstallments = plan.installments.map((inst) => {
      let paid = inst.paidAmountInr;
      if (original.installmentId && inst.id === original.installmentId) {
        paid = Math.max(0, paid - original.amountInr);
      }
      if (targetInstallmentId && inst.id === targetInstallmentId) {
        const availableOnInst = inst.amountInr - paid;
        if (payload.amountInr > availableOnInst) {
          throw new Error(
            `Replacement payment exceeds installment remaining balance (INR ${availableOnInst}).`
          );
        }
        paid += payload.amountInr;
      }
      const rem = Math.max(0, inst.amountInr - paid);
      return {
        ...inst,
        paidAmountInr: paid,
        remainingAmountInr: rem,
        status: rem === 0 ? ('PAID' as const) : ('DUE' as const),
        updatedAt: nowIso,
      };
    });

    const nextPaid = basePaid + payload.amountInr;
    const nextBalance = plan.netPayableInr - nextPaid;
    const updatedPlan: StudentFeePlanDto = {
      ...plan,
      paidAmountInr: nextPaid,
      balanceDueInr: nextBalance,
      status: nextBalance === 0 ? 'PAID' : 'PARTIAL',
      installments: updatedInstallments,
      updatedAt: nowIso,
    };

    this.rcpSeq += 1;
    const year = new Date().getUTCFullYear();
    const replacementReceiptNumber = `RCP-${year}-${String(this.rcpSeq).padStart(5, '0')}`;

    const voidedReceipt: FeePaymentReceiptDto = {
      ...original,
      isVoided: true,
      voidReason: payload.correctionReason.trim(),
      supersededByReceiptNumber: replacementReceiptNumber,
    };

    const replacementReceipt: FeePaymentReceiptDto = {
      id: this.nextId(),
      receiptNumber: replacementReceiptNumber,
      feePlanId: plan.id,
      installmentId: targetInstallmentId ?? null,
      studentId: plan.studentId,
      studentCode: plan.studentCode,
      studentName: plan.studentName,
      courseTitle: plan.courseTitle,
      feeComponent: payload.feeComponent ?? original.feeComponent,
      amountInr: payload.amountInr,
      paymentMode: payload.paymentMode,
      transactionRef: payload.transactionRef ?? null,
      bankName: payload.bankName?.trim() || null,
      depositDate: payload.depositDate || null,
      paymentDate: payload.paymentDate ? new Date(payload.paymentDate).toISOString() : nowIso,
      remarks: payload.remarks ?? null,
      recordedBy: DEV_PREVIEW_ADMIN_USER.id,
      recordedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      refundedAmountInr: 0,
      isVoided: false,
      voidReason: null,
      supersededByReceiptNumber: null,
      replacesReceiptNumber: original.receiptNumber,
      createdAt: nowIso,
    };

    this.feePlans[planIdx] = updatedPlan;
    this.receipts[rcpIdx] = voidedReceipt;
    this.receipts = [replacementReceipt, ...this.receipts];
    this.persistState();
    return { voidedReceipt, replacementReceipt, feePlan: updatedPlan };
  }

  listFeeReceipts(params: ListFeeReceiptsParams = {}): PaginatedResponse<FeePaymentReceiptDto> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = this.receipts.filter((r) => {
      if (params.studentId && r.studentId !== params.studentId) return false;
      if (params.feePlanId && r.feePlanId !== params.feePlanId) return false;
      if (params.paymentMode && r.paymentMode !== params.paymentMode) return false;
      if (search) {
        return (
          r.receiptNumber.toLowerCase().includes(search) ||
          r.studentName.toLowerCase().includes(search) ||
          r.studentCode.toLowerCase().includes(search) ||
          r.courseTitle.toLowerCase().includes(search)
        );
      }
      return true;
    });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total,
      totalPages,
    };
  }

  listFeeRefunds(params: ListFeeRefundsParams = {}): PaginatedResponse<FeeRefundDto> {
    const filtered = this.refunds.filter((r) => {
      if (params.studentId && r.studentId !== params.studentId) return false;
      if (params.paymentId && r.paymentId !== params.paymentId) return false;
      return true;
    });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total,
      totalPages,
    };
  }

  issueFeeRefund(payload: IssueFeeRefundPayload): {
    readonly refund: FeeRefundDto;
    readonly feePlan: StudentFeePlanDto;
  } {
    const rcpIdx = this.receipts.findIndex((r) => r.id === payload.paymentId);
    if (rcpIdx === -1) throw new Error('Receipt not found.');
    const receipt = this.receipts[rcpIdx]!;
    if (receipt.isVoided) {
      throw new Error(`Receipt ${receipt.receiptNumber} has been voided and cannot be refunded.`);
    }
    const maxRefundable = receipt.amountInr - receipt.refundedAmountInr;
    if (payload.amountInr <= 0 || payload.amountInr > maxRefundable) {
      throw new Error(
        `Refund exceeds refundable balance on ${receipt.receiptNumber} (INR ${maxRefundable}).`
      );
    }

    const planIdx = this.feePlans.findIndex((p) => p.id === receipt.feePlanId);
    if (planIdx === -1) throw new Error('Fee plan not found.');
    const plan = this.feePlans[planIdx]!;
    const nextPaid = Math.max(0, plan.paidAmountInr - payload.amountInr);
    const nextBalance = plan.netPayableInr - nextPaid;
    const nowIso = new Date().toISOString();

    const updatedPlan: StudentFeePlanDto = {
      ...plan,
      paidAmountInr: nextPaid,
      balanceDueInr: nextBalance,
      status: nextPaid === 0 ? 'REFUNDED' : 'PARTIAL',
      updatedAt: nowIso,
    };

    const updatedReceipt: FeePaymentReceiptDto = {
      ...receipt,
      refundedAmountInr: receipt.refundedAmountInr + payload.amountInr,
    };

    this.rfdSeq += 1;
    const year = new Date().getUTCFullYear();
    const refund: FeeRefundDto = {
      id: this.nextId(),
      refundNumber: `RFD-${year}-${String(this.rfdSeq).padStart(5, '0')}`,
      paymentId: receipt.id,
      receiptNumber: receipt.receiptNumber,
      studentId: receipt.studentId,
      studentCode: receipt.studentCode,
      studentName: receipt.studentName,
      amountInr: payload.amountInr,
      reason: payload.reason,
      refundMode: payload.refundMode,
      approvedBy: DEV_PREVIEW_ADMIN_USER.id,
      approvedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      refundedAt: payload.refundedAt ? new Date(payload.refundedAt).toISOString() : nowIso,
      createdAt: nowIso,
    };

    this.feePlans[planIdx] = updatedPlan;
    this.receipts[rcpIdx] = updatedReceipt;
    this.refunds = [refund, ...this.refunds];
    this.persistState();
    return { refund, feePlan: updatedPlan };
  }

  listOfficeExpenses(params: ListOfficeExpensesParams = {}): PaginatedResponse<OfficeExpenseDto> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = this.expenses.filter((e) => {
      if (params.category && e.category !== params.category) return false;
      if (params.approvalStatus && e.approvalStatus !== params.approvalStatus) return false;
      if (params.paymentMode && e.paymentMode !== params.paymentMode) return false;
      if (search) {
        return (
          e.expenseNumber.toLowerCase().includes(search) ||
          e.vendorName.toLowerCase().includes(search) ||
          e.description.toLowerCase().includes(search)
        );
      }
      return true;
    });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total,
      totalPages,
    };
  }

  createOfficeExpense(payload: CreateOfficeExpensePayload): { readonly expense: OfficeExpenseDto } {
    this.expSeq += 1;
    const nowIso = new Date().toISOString();
    const year = new Date(payload.expenseDate).getUTCFullYear() || new Date().getUTCFullYear();
    const expense: OfficeExpenseDto = {
      id: this.nextId(),
      expenseNumber: `EXP-${year}-${String(this.expSeq).padStart(5, '0')}`,
      category: payload.category,
      vendorName: payload.vendorName.trim(),
      amountInr: payload.amountInr,
      expenseDate: new Date(payload.expenseDate).toISOString(),
      paymentMode: payload.paymentMode,
      description: payload.description.trim(),
      voucherAttachmentUrl: sanitizeAttachmentUrl(payload.voucherAttachmentUrl),
      approvalStatus: 'PENDING',
      recordedBy: DEV_PREVIEW_ADMIN_USER.id,
      recordedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      approvedBy: null,
      approvedByLabel: null,
      approvedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.expenses = [expense, ...this.expenses];
    this.persistState();
    return { expense };
  }

  updateOfficeExpense(
    expenseId: string,
    payload: UpdateOfficeExpensePayload
  ): { readonly expense: OfficeExpenseDto } {
    const idx = this.expenses.findIndex((e) => e.id === expenseId);
    if (idx === -1) throw new Error('Office expense not found.');
    const existing = this.expenses[idx]!;
    const nowIso = new Date().toISOString();
    const updated: OfficeExpenseDto = {
      ...existing,
      category: payload.category ?? existing.category,
      vendorName:
        payload.vendorName !== undefined ? payload.vendorName.trim() : existing.vendorName,
      amountInr: payload.amountInr ?? existing.amountInr,
      expenseDate:
        payload.expenseDate !== undefined
          ? new Date(payload.expenseDate).toISOString()
          : existing.expenseDate,
      paymentMode: payload.paymentMode ?? existing.paymentMode,
      description:
        payload.description !== undefined ? payload.description.trim() : existing.description,
      voucherAttachmentUrl:
        payload.voucherAttachmentUrl !== undefined
          ? sanitizeAttachmentUrl(payload.voucherAttachmentUrl)
          : existing.voucherAttachmentUrl ?? null,
      updatedAt: nowIso,
    };
    this.expenses[idx] = updated;
    this.persistState();
    return { expense: updated };
  }

  reviewOfficeExpense(
    expenseId: string,
    payload: ReviewOfficeExpensePayload
  ): { readonly expense: OfficeExpenseDto } {
    const idx = this.expenses.findIndex((e) => e.id === expenseId);
    if (idx === -1) throw new Error('Office expense not found.');
    const existing = this.expenses[idx]!;
    if (existing.approvalStatus !== 'PENDING') {
      throw new Error(`Expense ${existing.expenseNumber} has already been reviewed.`);
    }
    const nowIso = new Date().toISOString();
    const updated: OfficeExpenseDto = {
      ...existing,
      approvalStatus: payload.decision,
      approvedBy: DEV_PREVIEW_ADMIN_USER.id,
      approvedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      approvedAt: nowIso,
      updatedAt: nowIso,
    };
    this.expenses[idx] = updated;
    this.persistState();
    return { expense: updated };
  }

  listBankDeposits(params: ListBankDepositsParams = {}): PaginatedResponse<BankDepositDto> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = this.bankDeposits.filter((d) => {
      if (params.dateFrom && d.depositDate < params.dateFrom) return false;
      if (params.dateTo && d.depositDate > params.dateTo) return false;
      if (search) {
        return (
          d.depositCode.toLowerCase().includes(search) ||
          d.bankAccountName.toLowerCase().includes(search) ||
          (d.slipOrUtrRef ?? '').toLowerCase().includes(search) ||
          (d.depositedBy ?? '').toLowerCase().includes(search)
        );
      }
      return true;
    });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total,
      totalPages,
    };
  }

  createBankDeposit(payload: CreateBankDepositPayload): { readonly deposit: BankDepositDto } {
    const { summary } = this.getFinanceSummary();
    if (payload.amountInr > summary.cashInHandInr) {
      throw Object.assign(
        new Error(
          `Bank deposit amount (INR ${payload.amountInr}) exceeds available Cash in Hand (INR ${summary.cashInHandInr}).`
        ),
        { status: 400, code: 'INSUFFICIENT_CASH_IN_HAND' }
      );
    }
    this.depSeq += 1;
    const year = new Date(`${payload.depositDate}T00:00:00Z`).getUTCFullYear() || new Date().getUTCFullYear();
    const nowIso = new Date().toISOString();
    const deposit: BankDepositDto = {
      id: this.nextId(),
      depositCode: `DEP-${year}-${String(this.depSeq).padStart(5, '0')}`,
      amountInr: payload.amountInr,
      bankAccountName: payload.bankAccountName.trim(),
      depositDate: payload.depositDate,
      slipOrUtrRef: payload.slipOrUtrRef?.trim() || null,
      depositedBy: payload.depositedBy?.trim() || DEV_PREVIEW_ADMIN_USER.displayName,
      notes: payload.notes?.trim() || null,
      recordedBy: DEV_PREVIEW_ADMIN_USER.id,
      recordedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.bankDeposits = [deposit, ...this.bankDeposits];
    this.persistState();
    return { deposit };
  }

  updateBankDeposit(
    depositId: string,
    payload: UpdateBankDepositPayload
  ): { readonly deposit: BankDepositDto } {
    const idx = this.bankDeposits.findIndex((d) => d.id === depositId);
    if (idx === -1) throw new Error('Bank deposit record not found.');
    const existing = this.bankDeposits[idx]!;
    if (payload.amountInr !== undefined) {
      const { summary } = this.getFinanceSummary();
      const maxAllowable = summary.cashInHandInr + existing.amountInr;
      if (payload.amountInr > maxAllowable) {
        throw Object.assign(
          new Error(
            `Updated bank deposit (INR ${payload.amountInr}) exceeds available Cash in Hand (INR ${maxAllowable}).`
          ),
          { status: 400, code: 'INSUFFICIENT_CASH_IN_HAND' }
        );
      }
    }
    const updated: BankDepositDto = {
      ...existing,
      amountInr: payload.amountInr ?? existing.amountInr,
      bankAccountName:
        payload.bankAccountName !== undefined
          ? payload.bankAccountName.trim()
          : existing.bankAccountName,
      depositDate: payload.depositDate ?? existing.depositDate,
      slipOrUtrRef:
        payload.slipOrUtrRef !== undefined
          ? payload.slipOrUtrRef?.trim() || null
          : existing.slipOrUtrRef,
      depositedBy:
        payload.depositedBy !== undefined
          ? payload.depositedBy?.trim() || null
          : existing.depositedBy,
      notes: payload.notes !== undefined ? payload.notes?.trim() || null : existing.notes,
      updatedAt: new Date().toISOString(),
    };
    this.bankDeposits[idx] = updated;
    this.persistState();
    return { deposit: updated };
  }

  // ---------------------------------------------------------------------------
  // PHASE 5.0 — ACADEMIC BATCHES, TIMETABLE, ATTENDANCE & NOTICES
  // ---------------------------------------------------------------------------

  private toBatchSummaryDto(batch: InternalAcademicBatch): AcademicBatchSummaryDto {
    return {
      id: batch.id,
      batchCode: batch.batchCode,
      batchName: batch.batchName,
      courseId: batch.courseId,
      courseTitle: batch.courseTitle,
      mode: batch.mode,
      classroomLabel: batch.classroomLabel,
      facultyName: batch.facultyName,
      maxCapacity: batch.maxCapacity,
      enrolledCount: batch.enrolledCount,
      availableSeats: Math.max(0, batch.maxCapacity - batch.enrolledCount),
      startDate: batch.startDate,
      endDate: batch.endDate,
      scheduleSummary: batch.scheduleSummary,
      status: batch.status,
      slotCount: batch.timetableSlots.length,
      createdAt: batch.createdAt,
      updatedAt: batch.updatedAt,
    };
  }

  private sortSlots(
    slots: readonly AcademicTimetableSlotDto[]
  ): AcademicTimetableSlotDto[] {
    return [...slots].sort((a, b) => {
      const diff = TIMETABLE_DAY_SORT[a.dayOfWeek] - TIMETABLE_DAY_SORT[b.dayOfWeek];
      if (diff !== 0) return diff;
      return a.startTime.localeCompare(b.startTime);
    });
  }

  private buildBatchDetailDto(batchId: string): AcademicBatchDetailDto {
    const batch = this.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Academic batch not found.');

    const statsByStudent = new Map<string, { attended: number; total: number }>();
    for (const rec of this.attendanceRecords.values()) {
      if (rec.batchId !== batchId) continue;
      const cur = statsByStudent.get(rec.studentId) ?? { attended: 0, total: 0 };
      cur.total += 1;
      if (rec.status === 'PRESENT' || rec.status === 'LATE') cur.attended += 1;
      statsByStudent.set(rec.studentId, cur);
    }

    const students: BatchStudentRosterItemDto[] = this.batchAssignments
      .filter((a) => a.batchId === batchId)
      .map((a) => {
        const adm = this.admissions.find(
          (item) => item.enrollment?.id === a.enrollmentId
        );
        const stats = statsByStudent.get(a.studentId) ?? { attended: 0, total: 0 };
        return {
          assignmentId: a.assignmentId,
          batchId: a.batchId,
          studentId: a.studentId,
          studentCode: adm?.studentCode ?? 'EE-STU-2026-0000',
          studentName: adm?.studentName ?? 'Enrolled Student',
          studentMobile: adm?.studentMobile ?? '9000000000',
          enrollmentId: a.enrollmentId,
          enrollmentCode: adm?.enrollment?.enrollmentCode ?? 'EE-ENR-2026-0000',
          courseTitle: adm?.courseTitle ?? batch.courseTitle ?? 'Program',
          assignedDate: a.assignedDate,
          status: a.status,
          transferNote: a.transferNote,
          attendedSessions: stats.attended,
          totalSessions: stats.total,
          attendancePercent: calcPercent(stats.attended, stats.total),
        };
      })
      .sort((a, b) => a.studentName.localeCompare(b.studentName));

    return {
      ...this.toBatchSummaryDto(batch),
      timetableSlots: this.sortSlots(batch.timetableSlots),
      students,
    };
  }

  getAcademicsOverview(date?: string): { readonly kpis: AcademicsOverviewKpisDto } {
    const targetDate = date || todayIsoDate();
    let activeBatches = 0;
    let upcomingBatches = 0;
    let totalSeatedStudents = 0;
    let totalCapacitySeats = 0;

    for (const b of this.batches) {
      if (b.status === 'ACTIVE') {
        activeBatches += 1;
        totalSeatedStudents += b.enrolledCount;
        totalCapacitySeats += b.maxCapacity;
      } else if (b.status === 'UPCOMING') {
        upcomingBatches += 1;
        totalSeatedStudents += b.enrolledCount;
        totalCapacitySeats += b.maxCapacity;
      }
    }

    const dayRecs = Array.from(this.attendanceRecords.values()).filter(
      (r) => r.attendanceDate === targetDate
    );
    const presentOrLate = dayRecs.filter(
      (r) => r.status === 'PRESENT' || r.status === 'LATE'
    ).length;

    const nowMs = Date.now();
    let activeNoticesCount = 0;
    let urgentNoticesCount = 0;
    for (const n of this.notices) {
      const pubMs = new Date(n.publishedAt).getTime();
      const expMs = n.expiresAt ? new Date(n.expiresAt).getTime() : null;
      if (pubMs <= nowMs && (expMs === null || expMs >= nowMs)) {
        activeNoticesCount += 1;
        if (n.priority === 'URGENT') urgentNoticesCount += 1;
      }
    }

    return {
      kpis: {
        date: targetDate,
        totalBatches: this.batches.length,
        activeBatches,
        upcomingBatches,
        totalSeatedStudents,
        totalCapacitySeats,
        seatUtilizationPercent: calcPercent(totalSeatedStudents, totalCapacitySeats),
        todayAttendanceMarkedCount: dayRecs.length,
        todayPresentOrLateCount: presentOrLate,
        todayAttendancePercent: calcPercent(presentOrLate, dayRecs.length),
        activeNoticesCount,
        urgentNoticesCount,
      },
    };
  }

  listAcademicBatches(
    params: ListAcademicBatchesParams = {}
  ): AcademicsPaginatedResult<AcademicBatchSummaryDto> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = this.batches
      .map((b) => this.toBatchSummaryDto(b))
      .filter((b) => {
        if (params.status && b.status !== params.status) return false;
        if (params.mode && b.mode !== params.mode) return false;
        if (params.courseId && b.courseId !== params.courseId) return false;
        if (search) {
          return (
            b.batchCode.toLowerCase().includes(search) ||
            b.batchName.toLowerCase().includes(search) ||
            b.facultyName.toLowerCase().includes(search) ||
            (b.courseTitle ?? '').toLowerCase().includes(search) ||
            (b.classroomLabel ?? '').toLowerCase().includes(search)
          );
        }
        return true;
      });

    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = filtered.length;
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  getAcademicBatchDetail(batchId: string): { readonly batch: AcademicBatchDetailDto } {
    return { batch: this.buildBatchDetailDto(batchId) };
  }

  createAcademicBatch(
    payload: CreateAcademicBatchPayload
  ): { readonly batch: AcademicBatchDetailDto } {
    if (payload.endDate && payload.endDate < payload.startDate) {
      throw new Error('Batch end date cannot be earlier than start date.');
    }
    this.batchSeq += 1;
    const year = new Date().getUTCFullYear();
    const batchCode =
      payload.batchCode?.trim().toUpperCase() ||
      `BCH-${year}-${String(this.batchSeq).padStart(4, '0')}`;
    if (this.batches.some((b) => b.batchCode === batchCode)) {
      throw new Error(`Batch code ${batchCode} already exists.`);
    }

    const courses = listPublicCourses();
    const matchedCourse = payload.courseId
      ? courses.find((c) => c.id === payload.courseId)
      : null;
    const id = this.nextId();
    const nowIso = new Date().toISOString();
    const slots: AcademicTimetableSlotDto[] = (payload.timetableSlots ?? []).map(
      (slot) => ({
        id: this.nextId(),
        batchId: id,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        topicOrRoom: slot.topicOrRoom.trim(),
        facultyName: slot.facultyName.trim(),
      })
    );

    const created: InternalAcademicBatch = {
      id,
      batchCode,
      batchName: payload.batchName.trim(),
      courseId: payload.courseId ?? null,
      courseTitle: matchedCourse?.name ?? null,
      mode: payload.mode,
      classroomLabel: payload.classroomLabel?.trim() || null,
      facultyName: payload.facultyName.trim(),
      maxCapacity: payload.maxCapacity,
      enrolledCount: 0,
      startDate: payload.startDate,
      endDate: payload.endDate || null,
      scheduleSummary: payload.scheduleSummary?.trim() || null,
      status: payload.status ?? 'UPCOMING',
      timetableSlots: this.sortSlots(slots),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.batches = [created, ...this.batches];
    this.persistState();
    return { batch: this.buildBatchDetailDto(id) };
  }

  updateAcademicBatch(
    batchId: string,
    payload: UpdateAcademicBatchPayload
  ): { readonly batch: AcademicBatchDetailDto } {
    const batch = this.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Academic batch not found.');
    const nextMax = payload.maxCapacity ?? batch.maxCapacity;
    if (nextMax < batch.enrolledCount) {
      throw new Error(
        `Batch max capacity (${nextMax}) cannot be less than enrolled students (${batch.enrolledCount}).`
      );
    }
    const nextStart = payload.startDate ?? batch.startDate;
    const nextEnd = payload.endDate !== undefined ? payload.endDate : batch.endDate;
    if (nextEnd && nextEnd < nextStart) {
      throw new Error('Batch end date cannot be earlier than start date.');
    }

    batch.batchName = payload.batchName?.trim() ?? batch.batchName;
    batch.mode = payload.mode ?? batch.mode;
    batch.classroomLabel =
      payload.classroomLabel !== undefined
        ? payload.classroomLabel?.trim() || null
        : batch.classroomLabel;
    batch.facultyName = payload.facultyName?.trim() ?? batch.facultyName;
    batch.maxCapacity = nextMax;
    batch.startDate = nextStart;
    batch.endDate = nextEnd;
    batch.scheduleSummary =
      payload.scheduleSummary !== undefined
        ? payload.scheduleSummary?.trim() || null
        : batch.scheduleSummary;
    batch.status = payload.status ?? batch.status;
    if (payload.timetableSlots !== undefined) {
      batch.timetableSlots = this.sortSlots(
        payload.timetableSlots.map((slot) => ({
          id: this.nextId(),
          batchId: batch.id,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          topicOrRoom: slot.topicOrRoom.trim(),
          facultyName: slot.facultyName.trim(),
        }))
      );
    }
    batch.updatedAt = new Date().toISOString();

    this.persistState();
    return { batch: this.buildBatchDetailDto(batchId) };
  }

  assignStudentToBatch(
    batchId: string,
    payload: AssignBatchStudentPayload
  ): {
    readonly batch: AcademicBatchDetailDto;
    readonly assignment: BatchStudentRosterItemDto;
    readonly transferredFromBatchCode: string | null;
  } {
    const targetBatch = this.batches.find((b) => b.id === batchId);
    if (!targetBatch) throw new Error('Target academic batch not found.');
    if (targetBatch.status === 'COMPLETED' || targetBatch.status === 'CANCELLED') {
      throw new Error(
        `Cannot assign students to a ${targetBatch.status.toLowerCase()} batch.`
      );
    }

    const existingActive = this.batchAssignments.find(
      (a) => a.enrollmentId === payload.enrollmentId && a.status === 'ACTIVE'
    );
    if (existingActive && existingActive.batchId === batchId) {
      throw new Error('Student enrollment is already actively assigned to this batch.');
    }
    if (targetBatch.enrolledCount >= targetBatch.maxCapacity) {
      throw new Error(
        `Batch ${targetBatch.batchCode} has reached maximum capacity (${targetBatch.maxCapacity}).`
      );
    }

    let transferredFromBatchCode: string | null = null;
    if (existingActive) {
      const prevBatch = this.batches.find((b) => b.id === existingActive.batchId);
      transferredFromBatchCode = prevBatch?.batchCode ?? null;
      existingActive.status = 'TRANSFERRED';
      existingActive.transferNote =
        payload.transferNote?.trim() || `Transferred to ${targetBatch.batchCode}`;
      if (prevBatch) {
        prevBatch.enrolledCount = Math.max(0, prevBatch.enrolledCount - 1);
        prevBatch.updatedAt = new Date().toISOString();
      }
    }

    targetBatch.enrolledCount += 1;
    targetBatch.updatedAt = new Date().toISOString();

    const assignmentId = this.nextId();
    this.batchAssignments.push({
      assignmentId,
      batchId,
      studentId: payload.studentId,
      enrollmentId: payload.enrollmentId,
      assignedDate: payload.assignedDate || todayIsoDate(),
      status: 'ACTIVE',
      transferNote: payload.transferNote?.trim() || null,
    });

    const detail = this.buildBatchDetailDto(batchId);
    const assignment = detail.students.find((s) => s.assignmentId === assignmentId)!;
    this.persistState();
    return {
      batch: detail,
      assignment,
      transferredFromBatchCode,
    };
  }

  getBatchAttendanceSheet(
    batchId: string,
    date?: string
  ): { readonly sheet: BatchAttendanceSheetDto } {
    const batch = this.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Academic batch not found.');
    const attendanceDate = date || todayIsoDate();

    const overallByStudent = new Map<string, { attended: number; total: number }>();
    const dateByStudent = new Map<string, InternalAttendanceRecord>();

    for (const rec of this.attendanceRecords.values()) {
      if (rec.batchId !== batchId) continue;
      const cur = overallByStudent.get(rec.studentId) ?? { attended: 0, total: 0 };
      cur.total += 1;
      if (rec.status === 'PRESENT' || rec.status === 'LATE') cur.attended += 1;
      overallByStudent.set(rec.studentId, cur);

      if (rec.attendanceDate === attendanceDate) {
        dateByStudent.set(rec.studentId, rec);
      }
    }

    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;
    let excusedCount = 0;
    let markedCount = 0;

    const entries: BatchAttendanceEntryDto[] = this.batchAssignments
      .filter((a) => a.batchId === batchId && a.status === 'ACTIVE')
      .map((a) => {
        const adm = this.admissions.find(
          (item) => item.enrollment?.id === a.enrollmentId
        );
        const rec = dateByStudent.get(a.studentId) ?? null;
        const overall = overallByStudent.get(a.studentId) ?? {
          attended: 0,
          total: 0,
        };
        if (rec) {
          markedCount += 1;
          if (rec.status === 'PRESENT') presentCount += 1;
          else if (rec.status === 'ABSENT') absentCount += 1;
          else if (rec.status === 'LATE') lateCount += 1;
          else if (rec.status === 'EXCUSED') excusedCount += 1;
        }
        return {
          studentId: a.studentId,
          studentCode: adm?.studentCode ?? 'EE-STU-2026-0000',
          studentName: adm?.studentName ?? 'Enrolled Student',
          enrollmentCode: adm?.enrollment?.enrollmentCode ?? 'EE-ENR-2026-0000',
          status: rec?.status ?? null,
          remarks: rec?.remarks ?? null,
          markedBy: rec?.markedBy ?? null,
          markedByLabel: rec?.markedByLabel ?? null,
          markedAt: rec?.markedAt ?? null,
          overallAttendancePercent: calcPercent(overall.attended, overall.total),
        };
      })
      .sort((a, b) => a.studentName.localeCompare(b.studentName));

    return {
      sheet: {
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
          attendancePercent: calcPercent(presentCount + lateCount, markedCount),
        },
        entries,
      },
    };
  }

  markBatchAttendance(
    batchId: string,
    payload: MarkBatchAttendancePayload
  ): { readonly sheet: BatchAttendanceSheetDto } {
    const batch = this.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Academic batch not found.');
    const activeIds = new Set(
      this.batchAssignments
        .filter((a) => a.batchId === batchId && a.status === 'ACTIVE')
        .map((a) => a.studentId)
    );
    const nowIso = new Date().toISOString();
    for (const entry of payload.entries) {
      if (!activeIds.has(entry.studentId)) {
        throw new Error('One or more students are not actively assigned to this batch.');
      }
      this.attendanceRecords.set(
        `${batchId}:${entry.studentId}:${payload.attendanceDate}`,
        {
          batchId,
          studentId: entry.studentId,
          attendanceDate: payload.attendanceDate,
          status: entry.status,
          remarks: entry.remarks?.trim() || null,
          markedBy: DEV_PREVIEW_ADMIN_USER.id,
          markedByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
          markedAt: nowIso,
        }
      );
    }

    this.persistState();
    return this.getBatchAttendanceSheet(batchId, payload.attendanceDate);
  }

  listAcademicNotices(
    params: ListAcademicNoticesParams = {}
  ): AcademicsPaginatedResult<AcademicNoticeDto> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const nowMs = Date.now();
    const filtered = this.notices
      .map((n) => {
        const pubMs = new Date(n.publishedAt).getTime();
        const expMs = n.expiresAt ? new Date(n.expiresAt).getTime() : null;
        return {
          ...n,
          isActive: pubMs <= nowMs && (expMs === null || expMs >= nowMs),
        };
      })
      .filter((n) => {
        if (params.audience && n.audience !== params.audience) return false;
        if (params.priority && n.priority !== params.priority) return false;
        if (params.batchId && n.batchId !== params.batchId) return false;
        if (params.activeOnly && !n.isActive) return false;
        if (search) {
          return (
            n.noticeCode.toLowerCase().includes(search) ||
            n.title.toLowerCase().includes(search) ||
            n.body.toLowerCase().includes(search)
          );
        }
        return true;
      });

    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = filtered.length;
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  createAcademicNotice(
    payload: CreateAcademicNoticePayload
  ): { readonly notice: AcademicNoticeDto } {
    if (payload.audience === 'BATCH_SPECIFIC' && !payload.batchId) {
      throw new Error('Batch selection is required for batch-specific notices.');
    }
    const batch = payload.batchId
      ? this.batches.find((b) => b.id === payload.batchId)
      : null;
    if (payload.batchId && !batch) {
      throw new Error('Referenced academic batch was not found.');
    }

    this.noticeSeq += 1;
    const year = new Date().getUTCFullYear();
    const nowIso = new Date().toISOString();
    const publishedAt = payload.publishedAt ?? nowIso;
    const expiresAt = payload.expiresAt ?? null;
    const nowMs = Date.now();
    const isActive =
      new Date(publishedAt).getTime() <= nowMs &&
      (expiresAt === null || new Date(expiresAt).getTime() >= nowMs);

    const created: AcademicNoticeDto = {
      id: this.nextId(),
      noticeCode: `NTC-${year}-${String(this.noticeSeq).padStart(4, '0')}`,
      title: payload.title.trim(),
      body: payload.body.trim(),
      audience: payload.audience,
      batchId: batch?.id ?? null,
      batchCode: batch?.batchCode ?? null,
      batchName: batch?.batchName ?? null,
      priority: payload.priority,
      publishedAt,
      expiresAt,
      isActive,
      createdBy: DEV_PREVIEW_ADMIN_USER.id,
      createdByLabel: DEV_PREVIEW_ADMIN_USER.displayName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.notices = [created, ...this.notices];
    this.persistState();
    return { notice: created };
  }

  updateAcademicNotice(
    noticeId: string,
    payload: UpdateAcademicNoticePayload
  ): { readonly notice: AcademicNoticeDto } {
    const idx = this.notices.findIndex((n) => n.id === noticeId);
    if (idx === -1) throw new Error('Academic notice not found.');
    const existing = this.notices[idx]!;
    const nextAudience = payload.audience ?? existing.audience;
    const nextBatchId =
      payload.batchId !== undefined ? payload.batchId : existing.batchId;
    if (nextAudience === 'BATCH_SPECIFIC' && !nextBatchId) {
      throw new Error('Batch selection is required for batch-specific notices.');
    }
    const batch = nextBatchId
      ? this.batches.find((b) => b.id === nextBatchId) ?? null
      : null;
    if (nextBatchId && !batch) {
      throw new Error('Referenced academic batch was not found.');
    }
    const publishedAt = payload.publishedAt ?? existing.publishedAt;
    const expiresAt =
      payload.expiresAt !== undefined ? payload.expiresAt : existing.expiresAt;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const isActive =
      new Date(publishedAt).getTime() <= nowMs &&
      (expiresAt === null || new Date(expiresAt).getTime() >= nowMs);

    const updated: AcademicNoticeDto = {
      ...existing,
      title: payload.title !== undefined ? payload.title.trim() : existing.title,
      body: payload.body !== undefined ? payload.body.trim() : existing.body,
      audience: nextAudience,
      batchId: batch?.id ?? null,
      batchCode: batch?.batchCode ?? null,
      batchName: batch?.batchName ?? null,
      priority: payload.priority ?? existing.priority,
      publishedAt,
      expiresAt,
      isActive,
      updatedAt: nowIso,
    };
    this.notices[idx] = updated;
    this.persistState();
    return { notice: updated };
  }

  // ---------------------------------------------------------------------------
  // PHASE 6.0 — ADMIN LMS STUDIO & STUDENT PORTAL (DEV PREVIEW STORE)
  // ---------------------------------------------------------------------------

  private findPublicCourseByIdOrSlug(idOrSlug: string) {
    const courses = listPublicCourses();
    const normalized = idOrSlug.trim().toLowerCase();
    return (
      courses.find(
        (c) =>
          c.id === idOrSlug ||
          c.slug.toLowerCase() === normalized ||
          (c.code && c.code.toLowerCase() === normalized) ||
          c.legacySlugs.some((legacy) => legacy.toLowerCase() === normalized) ||
          (normalized === 'cae' &&
            c.slug === 'cae-certified-accounting-executive')
      ) ?? null
    );
  }

  private matchesCourseEnrollment(
    enrollmentCourseSlug: string,
    course: { readonly id: string; readonly slug: string; readonly legacySlugs?: readonly string[] }
  ): boolean {
    if (enrollmentCourseSlug === course.slug) return true;
    const norm = enrollmentCourseSlug.trim().toLowerCase();
    if (course.legacySlugs?.some((legacy) => legacy.toLowerCase() === norm)) {
      return true;
    }
    if (
      (norm === 'cae' || norm === 'ai-powered-cae') &&
      course.slug === 'cae-certified-accounting-executive'
    ) {
      return true;
    }
    if (norm === 'ai-powered-boc' && course.slug === 'boc-basic-of-computer') {
      return true;
    }
    if (
      norm === 'ai-powered-ccc' &&
      course.slug === 'ccc-course-on-computer-concepts'
    ) {
      return true;
    }
    if (
      norm === 'career-yatra-from-confusion-to-clarity' &&
      course.slug === 'career-yatra'
    ) {
      return true;
    }
    if (
      (norm === 'ai-powered-excel-expert' || norm === 'excel-essential-to-ultimate') &&
      course.slug === 'excel-expert'
    ) {
      return true;
    }
    if (norm === 'ai-powered-ms-office-expert' && course.slug === 'office-expert') {
      return true;
    }
    if (
      (norm === 'ai-powered-tallyprime-basicpro' ||
        norm === 'ai-powered-tallyprime-basic-pro') &&
      course.slug === 'tallyprime-basic-pro'
    ) {
      return true;
    }
    if (
      norm === 'ai-powered-tallyprime-ultimate' &&
      course.slug === 'tallyprime-ultimate'
    ) {
      return true;
    }
    if (
      norm === 'ai-powered-digital-detox' &&
      course.slug === 'digital-detox'
    ) {
      return true;
    }
    if (
      norm === 'ai-powered-hr-management' &&
      course.slug === 'certificate-in-hr-management'
    ) {
      return true;
    }
    if (
      norm === 'personality-development' &&
      course.slug === 'ai-powered-personality-development'
    ) {
      return true;
    }
    if (
      norm === 'ai-powered-sales-management' &&
      course.slug === 'certificate-in-sales-management'
    ) {
      return true;
    }
    if (
      norm === 'spoken-english' &&
      course.slug === 'ai-powered-spoken-english-essential'
    ) {
      return true;
    }
    return false;
  }

  private refreshAssignmentCounters(assignmentId: string): void {
    const assignment = this.lmsAssignments.find((a) => a.id === assignmentId);
    if (!assignment) return;
    const subs = this.lmsSubmissions.filter((s) => s.assignmentId === assignmentId);
    assignment.submissionCount = subs.length;
    assignment.pendingReviewCount = subs.filter(
      (s) => s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW'
    ).length;
  }

  listAdminLmsCourses(
    params: ListAdminLmsCoursesParams = {}
  ): LmsPaginatedResult<LmsCourseOverviewItemDto> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const courses = listPublicCourses();

    const mapped: LmsCourseOverviewItemDto[] = courses
      .map((c, idx) => {
        const mods = this.lmsModules.filter((m) => m.courseId === c.id);
        const publishedMods = mods.filter((m) => m.isPublished);
        const allLessons = mods.flatMap((m) => m.lessons);
        const publishedLessons = publishedMods.flatMap((m) =>
          m.lessons.filter((l) => l.isPublished)
        );
        const materials = this.lmsMaterials.filter(
          (mat) => mat.courseId === c.id && mat.isActive
        );
        const assignments = this.lmsAssignments.filter(
          (a) => a.courseId === c.id
        );
        const pendingSubmissions = this.lmsSubmissions.filter(
          (s) =>
            s.courseId === c.id &&
            (s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW')
        ).length;
        const activeLearners = this.admissions.filter(
          (adm) =>
            this.matchesCourseEnrollment(adm.courseSlug, c) &&
            adm.enrollment &&
            adm.enrollment.digitalAccessStatus === 'ACTIVE'
        ).length;

        return {
          courseId: c.id,
          courseCode: c.code ?? `EE-CRS-${String(idx + 1).padStart(2, '0')}`,
          courseSlug: c.slug,
          courseTitle: c.name,
          moduleCount: mods.length,
          publishedModuleCount: publishedMods.length,
          lessonCount: allLessons.length,
          publishedLessonCount: publishedLessons.length,
          materialCount: materials.length,
          assignmentCount: assignments.length,
          pendingSubmissionsCount: pendingSubmissions,
          activeLearnersCount: activeLearners,
        };
      })
      .filter((item) => {
        if (!search) return true;
        return (
          item.courseTitle.toLowerCase().includes(search) ||
          item.courseCode.toLowerCase().includes(search) ||
          item.courseSlug.toLowerCase().includes(search)
        );
      });

    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    const total = mapped.length;
    return {
      items: mapped.slice((page - 1) * pageSize, page * pageSize),
      total,
      page,
      pageSize,
    };
  }

  getAdminLmsCourseCurriculum(courseId: string): {
    readonly curriculum: AdminLmsCourseCurriculumDto;
  } {
    const course = this.findPublicCourseByIdOrSlug(courseId);
    if (!course) {
      throw new Error('Course not found in Central Course Master.');
    }
    const idx = listPublicCourses().findIndex((c) => c.id === course.id);
    const modules = this.lmsModules
      .filter((m) => m.courseId === course.id)
      .sort((a, b) => a.moduleNumber - b.moduleNumber)
      .map((m) => ({
        ...m,
        lessons: [...m.lessons].sort((a, b) => a.lessonNumber - b.lessonNumber),
      }));
    const studyMaterials = this.lmsMaterials
      .filter((m) => m.courseId === course.id)
      .map((m) => ({ ...m }));
    const assignments = this.lmsAssignments
      .filter((a) => a.courseId === course.id)
      .map((a) => ({ ...a }));

    return {
      curriculum: {
        courseId: course.id,
        courseCode: course.code ?? `EE-CRS-${String(idx + 1).padStart(2, '0')}`,
        courseSlug: course.slug,
        courseTitle: course.name,
        modules,
        studyMaterials,
        assignments,
      },
    };
  }

  createLmsModule(
    courseId: string,
    payload: CreateLmsModulePayload
  ): { readonly module: LmsModuleDto } {
    const course = this.findPublicCourseByIdOrSlug(courseId);
    if (!course) throw new Error('Course not found.');
    const duplicate = this.lmsModules.some(
      (m) => m.courseId === course.id && m.moduleNumber === payload.moduleNumber
    );
    if (duplicate) {
      throw new Error(
        `Module #${payload.moduleNumber} already exists for this course.`
      );
    }
    const nowIso = new Date().toISOString();
    const created: Mutable<LmsModuleDto> = {
      id: this.nextId(),
      courseId: course.id,
      moduleNumber: payload.moduleNumber,
      title: payload.title.trim(),
      description: payload.description?.trim() || null,
      isPublished: payload.isPublished ?? false,
      createdAt: nowIso,
      updatedAt: nowIso,
      lessons: [],
    };
    this.lmsModules.push(created);
    this.persistState();
    return { module: { ...created } };
  }

  updateLmsModule(
    moduleId: string,
    payload: UpdateLmsModulePayload
  ): { readonly module: LmsModuleDto } {
    const target = this.lmsModules.find((m) => m.id === moduleId);
    if (!target) throw new Error('Course module not found.');
    if (payload.moduleNumber !== undefined) {
      const conflict = this.lmsModules.some(
        (m) =>
          m.id !== moduleId &&
          m.courseId === target.courseId &&
          m.moduleNumber === payload.moduleNumber
      );
      if (conflict) {
        throw new Error(
          `Module #${payload.moduleNumber} already exists for this course.`
        );
      }
      target.moduleNumber = payload.moduleNumber;
    }
    if (payload.title !== undefined) target.title = payload.title.trim();
    if (payload.description !== undefined) {
      target.description = payload.description?.trim() || null;
    }
    if (payload.isPublished !== undefined) {
      target.isPublished = payload.isPublished;
    }
    target.updatedAt = new Date().toISOString();
    this.persistState();
    return { module: { ...target, lessons: [...target.lessons] } };
  }

  createLmsLesson(
    moduleId: string,
    payload: CreateLmsLessonPayload
  ): { readonly lesson: LmsLessonDto } {
    const mod = this.lmsModules.find((m) => m.id === moduleId);
    if (!mod) throw new Error('Course module not found.');
    if (payload.videoEmbedUrl) {
      const check = validateVideoEmbedUrlClient(payload.videoEmbedUrl);
      if (!check.valid) {
        throw new Error(check.reason ?? 'Invalid video embed URL.');
      }
    }
    if (
      payload.contentType === 'VIDEO' &&
      (!payload.videoEmbedUrl || !payload.videoEmbedUrl.trim())
    ) {
      throw new Error('VIDEO lessons require a valid HTTPS embed URL.');
    }
    const conflict = mod.lessons.some(
      (l) => l.lessonNumber === payload.lessonNumber
    );
    if (conflict) {
      throw new Error(
        `Lesson #${payload.lessonNumber} already exists in this module.`
      );
    }
    const nowIso = new Date().toISOString();
    const created: LmsLessonDto = {
      id: this.nextId(),
      moduleId: mod.id,
      courseId: mod.courseId,
      lessonNumber: payload.lessonNumber,
      title: payload.title.trim(),
      contentType: payload.contentType,
      summary: payload.summary?.trim() || null,
      bodyMarkdown: payload.bodyMarkdown?.trim() || null,
      videoEmbedUrl: payload.videoEmbedUrl?.trim() || null,
      durationMinutes: payload.durationMinutes ?? 15,
      isPreview: payload.isPreview ?? false,
      isPublished: payload.isPublished ?? false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    mod.lessons = [...mod.lessons, created].sort(
      (a, b) => a.lessonNumber - b.lessonNumber
    );
    this.persistState();
    return { lesson: created };
  }

  updateLmsLesson(
    lessonId: string,
    payload: UpdateLmsLessonPayload
  ): { readonly lesson: LmsLessonDto } {
    for (const mod of this.lmsModules) {
      const idx = mod.lessons.findIndex((l) => l.id === lessonId);
      if (idx === -1) continue;
      const existing = mod.lessons[idx]!;
      if (payload.videoEmbedUrl) {
        const check = validateVideoEmbedUrlClient(payload.videoEmbedUrl);
        if (!check.valid) {
          throw new Error(check.reason ?? 'Invalid video embed URL.');
        }
      }
      const next: LmsLessonDto = {
        ...existing,
        lessonNumber: payload.lessonNumber ?? existing.lessonNumber,
        title:
          payload.title !== undefined ? payload.title.trim() : existing.title,
        contentType: payload.contentType ?? existing.contentType,
        summary:
          payload.summary !== undefined
            ? payload.summary?.trim() || null
            : existing.summary,
        bodyMarkdown:
          payload.bodyMarkdown !== undefined
            ? payload.bodyMarkdown?.trim() || null
            : existing.bodyMarkdown,
        videoEmbedUrl:
          payload.videoEmbedUrl !== undefined
            ? payload.videoEmbedUrl?.trim() || null
            : existing.videoEmbedUrl,
        durationMinutes: payload.durationMinutes ?? existing.durationMinutes,
        isPreview: payload.isPreview ?? existing.isPreview,
        isPublished: payload.isPublished ?? existing.isPublished,
        updatedAt: new Date().toISOString(),
      };
      const copy = [...mod.lessons];
      copy[idx] = next;
      mod.lessons = copy.sort((a, b) => a.lessonNumber - b.lessonNumber);
      this.persistState();
      return { lesson: next };
    }
    throw new Error('Lesson not found.');
  }

  listCourseAudioTopicsPreview(courseIdOrSlug: string): Array<{
    readonly id: string;
    readonly materialCode: string;
    readonly title: string;
    readonly moduleTitle: string | null;
    readonly durationMinutes: number | null;
    readonly topicNotes: string | null;
    readonly versionLabel: string;
  }> {
    const course = this.findPublicCourseByIdOrSlug(courseIdOrSlug);
    if (!course) return [];
    return this.lmsMaterials
      .filter(
        (m) =>
          m.courseId === course.id &&
          m.resourceType === 'AUDIO' &&
          m.isActive
      )
      .map((m) => ({
        id: m.id,
        materialCode: m.materialCode,
        title: m.title,
        moduleTitle: m.moduleTitle,
        durationMinutes: m.durationMinutes ?? null,
        topicNotes: m.topicNotes ?? null,
        versionLabel: m.versionLabel,
      }));
  }

  createLmsStudyMaterial(
    courseId: string,
    payload: CreateLmsStudyMaterialPayload
  ): { readonly material: LmsStudyMaterialDto } {
    const course = this.findPublicCourseByIdOrSlug(courseId);
    if (!course) throw new Error('Course not found.');
    const urlCheck = validateViewOnlyMaterialUrlClient(
      payload.viewOnlyUrl,
      payload.resourceType
    );
    if (!urlCheck.valid) {
      throw new Error(
        urlCheck.reason ?? 'Invalid view-only study material URL.'
      );
    }
    const mod = payload.moduleId
      ? this.lmsModules.find(
          (m) => m.id === payload.moduleId && m.courseId === course.id
        ) ?? null
      : null;
    if (payload.moduleId && !mod) {
      throw new Error('Selected module does not belong to this course.');
    }
    this.materialSeq += 1;
    const year = new Date().getUTCFullYear();
    const nowIso = new Date().toISOString();
    const licenseTier: LmsLicenseTier =
      payload.licenseTier ?? 'STUDENT_INDIVIDUAL';
    if (
      licenseTier === 'STUDENT_INDIVIDUAL' &&
      payload.allowAuthorizedPrint === true
    ) {
      throw new Error(
        'Authorized print is only permitted for FRANCHISEE_PARTNER licenses.'
      );
    }
    const created: Mutable<LmsStudyMaterialDto> = {
      id: this.nextId(),
      materialCode: `MAT-${year}-${String(this.materialSeq).padStart(4, '0')}`,
      courseId: course.id,
      moduleId: mod?.id ?? null,
      moduleTitle: mod?.title ?? null,
      title: payload.title.trim(),
      resourceType: payload.resourceType,
      viewOnlyUrl: payload.viewOnlyUrl.trim(),
      versionLabel: payload.versionLabel?.trim() || 'v1.0',
      durationMinutes:
        typeof payload.durationMinutes === 'number' &&
        Number.isFinite(payload.durationMinutes) &&
        payload.durationMinutes > 0
          ? Math.round(payload.durationMinutes)
          : null,
      topicNotes: payload.topicNotes?.trim() || null,
      licenseTier,
      allowOfflineVault: payload.allowOfflineVault ?? true,
      allowAuthorizedPrint:
        licenseTier === 'FRANCHISEE_PARTNER'
          ? (payload.allowAuthorizedPrint ?? false)
          : false,
      maxDevices: payload.maxDevices ?? 2,
      isActive: payload.isActive ?? true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.lmsMaterials = [created, ...this.lmsMaterials];
    this.persistState();
    return { material: { ...created } };
  }

  updateLmsStudyMaterial(
    materialId: string,
    payload: UpdateLmsStudyMaterialPayload
  ): { readonly material: LmsStudyMaterialDto } {
    const target = this.lmsMaterials.find((m) => m.id === materialId);
    if (!target) throw new Error('Study material not found.');
    const nextResourceType = payload.resourceType ?? target.resourceType;
    if (payload.viewOnlyUrl !== undefined) {
      const check = validateViewOnlyMaterialUrlClient(
        payload.viewOnlyUrl,
        nextResourceType
      );
      if (!check.valid) {
        throw new Error(check.reason ?? 'Invalid view-only URL.');
      }
      target.viewOnlyUrl = payload.viewOnlyUrl.trim();
    }
    const nextTier = payload.licenseTier ?? target.licenseTier;
    if (
      nextTier === 'STUDENT_INDIVIDUAL' &&
      payload.allowAuthorizedPrint === true
    ) {
      throw new Error(
        'Authorized print is only permitted for FRANCHISEE_PARTNER licenses.'
      );
    }
    if (payload.moduleId !== undefined) {
      const mod = payload.moduleId
        ? this.lmsModules.find(
            (m) => m.id === payload.moduleId && m.courseId === target.courseId
          ) ?? null
        : null;
      target.moduleId = mod?.id ?? null;
      target.moduleTitle = mod?.title ?? null;
    }
    if (payload.title !== undefined) target.title = payload.title.trim();
    if (payload.resourceType !== undefined) {
      target.resourceType = payload.resourceType;
    }
    if (payload.versionLabel !== undefined) {
      target.versionLabel = payload.versionLabel.trim() || 'v1.0';
    }
    if (payload.durationMinutes !== undefined) {
      target.durationMinutes =
        typeof payload.durationMinutes === 'number' &&
        Number.isFinite(payload.durationMinutes) &&
        payload.durationMinutes > 0
          ? Math.round(payload.durationMinutes)
          : null;
    }
    if (payload.topicNotes !== undefined) {
      target.topicNotes = payload.topicNotes?.trim() || null;
    }
    target.licenseTier = nextTier;
    if (payload.allowOfflineVault !== undefined) {
      target.allowOfflineVault = payload.allowOfflineVault;
    }
    target.allowAuthorizedPrint =
      nextTier === 'FRANCHISEE_PARTNER'
        ? (payload.allowAuthorizedPrint ?? target.allowAuthorizedPrint)
        : false;
    if (payload.maxDevices !== undefined) {
      target.maxDevices = payload.maxDevices;
    }
    if (payload.isActive !== undefined) target.isActive = payload.isActive;
    target.updatedAt = new Date().toISOString();
    this.persistState();
    return { material: { ...target } };
  }

  createLmsAssignment(
    courseId: string,
    payload: CreateLmsAssignmentPayload
  ): { readonly assignment: LmsAssignmentDto } {
    const course = this.findPublicCourseByIdOrSlug(courseId);
    if (!course) throw new Error('Course not found.');
    const maxMarks = payload.maxMarks ?? 100;
    const passingMarks = payload.passingMarks ?? 40;
    if (passingMarks > maxMarks) {
      throw new Error('Passing marks cannot exceed maximum marks.');
    }
    const mod = payload.moduleId
      ? this.lmsModules.find(
          (m) => m.id === payload.moduleId && m.courseId === course.id
        ) ?? null
      : null;
    this.assignmentSeq += 1;
    const year = new Date().getUTCFullYear();
    const nowIso = new Date().toISOString();
    const created: Mutable<LmsAssignmentDto> = {
      id: this.nextId(),
      assignmentCode: `ASN-${year}-${String(this.assignmentSeq).padStart(4, '0')}`,
      courseId: course.id,
      moduleId: mod?.id ?? null,
      moduleTitle: mod?.title ?? null,
      title: payload.title.trim(),
      instructions: payload.instructions.trim(),
      maxMarks,
      passingMarks,
      dueDaysFromEnrolment: payload.dueDaysFromEnrolment ?? null,
      isPublished: payload.isPublished ?? true,
      submissionCount: 0,
      pendingReviewCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.lmsAssignments = [created, ...this.lmsAssignments];
    this.persistState();
    return { assignment: { ...created } };
  }

  updateLmsAssignment(
    assignmentId: string,
    payload: UpdateLmsAssignmentPayload
  ): { readonly assignment: LmsAssignmentDto } {
    const target = this.lmsAssignments.find((a) => a.id === assignmentId);
    if (!target) throw new Error('Assignment not found.');
    const nextMax = payload.maxMarks ?? target.maxMarks;
    const nextPass = payload.passingMarks ?? target.passingMarks;
    if (nextPass > nextMax) {
      throw new Error('Passing marks cannot exceed maximum marks.');
    }
    if (payload.title !== undefined) target.title = payload.title.trim();
    if (payload.instructions !== undefined) {
      target.instructions = payload.instructions.trim();
    }
    target.maxMarks = nextMax;
    target.passingMarks = nextPass;
    if (payload.dueDaysFromEnrolment !== undefined) {
      target.dueDaysFromEnrolment = payload.dueDaysFromEnrolment;
    }
    if (payload.isPublished !== undefined) {
      target.isPublished = payload.isPublished;
    }
    target.updatedAt = new Date().toISOString();
    this.persistState();
    return { assignment: { ...target } };
  }

  listLmsSubmissions(
    params: ListLmsSubmissionsParams = {}
  ): LmsPaginatedResult<LmsAssignmentSubmissionDto> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = this.lmsSubmissions.filter((s) => {
      if (params.courseId && s.courseId !== params.courseId) return false;
      if (params.assignmentId && s.assignmentId !== params.assignmentId) {
        return false;
      }
      if (params.status && s.status !== params.status) return false;
      if (search) {
        return (
          s.assignmentCode.toLowerCase().includes(search) ||
          s.assignmentTitle.toLowerCase().includes(search) ||
          s.studentCode.toLowerCase().includes(search) ||
          s.studentName.toLowerCase().includes(search) ||
          s.courseTitle.toLowerCase().includes(search)
        );
      }
      return true;
    });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  }

  gradeLmsSubmission(
    submissionId: string,
    payload: GradeLmsSubmissionPayload
  ): { readonly submission: LmsAssignmentSubmissionDto } {
    const target = this.lmsSubmissions.find((s) => s.id === submissionId);
    if (!target) throw new Error('Assignment submission not found.');
    if (payload.status === 'GRADED') {
      if (payload.marksAwarded === null || payload.marksAwarded === undefined) {
        throw new Error('Marks awarded are required when marking GRADED.');
      }
      if (payload.marksAwarded < 0 || payload.marksAwarded > target.maxMarks) {
        throw new Error(
          `Marks awarded must be between 0 and ${target.maxMarks}.`
        );
      }
    }
    const nowIso = new Date().toISOString();
    target.status = payload.status;
    target.marksAwarded =
      payload.status === 'GRADED' ? (payload.marksAwarded ?? 0) : null;
    target.passed =
      payload.status === 'GRADED' && target.marksAwarded !== null
        ? target.marksAwarded >= target.passingMarks
        : null;
    target.facultyFeedback = payload.facultyFeedback.trim();
    target.gradedBy = DEV_PREVIEW_ADMIN_USER.id;
    target.gradedByLabel = DEV_PREVIEW_ADMIN_USER.displayName;
    target.gradedAt = nowIso;
    target.updatedAt = nowIso;

    this.refreshAssignmentCounters(target.assignmentId);
    const asn = this.lmsAssignments.find((a) => a.id === target.assignmentId);
    if (asn?.moduleId) {
      const mod = this.lmsModules.find((m) => m.id === asn.moduleId);
      if (mod) {
        this.mergeStudentModuleExamRecord(target.studentId, target.courseId, {
          moduleNo: mod.moduleNumber,
          moduleTitle: mod.title,
          assignmentSubmitted: payload.status !== 'RESUBMIT_REQUIRED',
          maxMarks: target.maxMarks,
          obtainedMarks:
            payload.status === 'GRADED' && target.marksAwarded !== null
              ? target.marksAwarded
              : 0,
          examDate: payload.status === 'GRADED' ? todayIsoDate() : null,
          passed:
            payload.status === 'GRADED' &&
            target.marksAwarded !== null &&
            target.marksAwarded >= target.passingMarks,
        });
      }
    }
    this.persistState();
    return { submission: { ...target } };
  }

  // --- Student Portal Dev Preview Methods (default demo learner: Saurabh Pandey) ---

  private getDefaultPreviewStudent() {
    const adm =
      this.admissions.find((a) => a.studentId === makeUuid(401)) ??
      this.admissions[0];
    return {
      studentId: adm.studentId,
      studentCode: adm.studentCode,
      fullName: adm.studentName,
      email: adm.studentEmail,
      mobile: adm.studentMobile,
    };
  }

  getStudentDashboard(studentId?: string): {
    readonly dashboard: StudentDashboardSummaryDto;
  } {
    const student = studentId
      ? (() => {
          const match = this.admissions.find((a) => a.studentId === studentId);
          return match
            ? {
                studentId: match.studentId,
                studentCode: match.studentCode,
                fullName: match.studentName,
                email: match.studentEmail,
                mobile: match.studentMobile,
              }
            : this.getDefaultPreviewStudent();
        })()
      : this.getDefaultPreviewStudent();

    const publicCourses = listPublicCourses();
    const studentAdmissions = this.admissions.filter(
      (a) => a.studentId === student.studentId && a.enrollment
    );

    const enrolledCourses: StudentDashboardCourseCardDto[] = [];
    let totalPublishedAll = 0;
    let totalCompletedAll = 0;
    let totalPendingAssignments = 0;
    let resumeLearning: StudentResumeLearningDto | null = null;

    for (const adm of studentAdmissions) {
      const enr = adm.enrollment!;
      const course =
        this.findPublicCourseByIdOrSlug(enr.courseSlug) ?? publicCourses[0];
      const idx = publicCourses.findIndex((c) => c.id === course.id);
      const publishedMods = this.lmsModules
        .filter((m) => m.courseId === course.id && m.isPublished)
        .sort((a, b) => a.moduleNumber - b.moduleNumber);

      let totalPublished = 0;
      let completed = 0;
      let nextLesson: StudentResumeLearningDto | null = null;

      for (const mod of publishedMods) {
        const pubLessons = [...mod.lessons]
          .filter((l) => l.isPublished)
          .sort((a, b) => a.lessonNumber - b.lessonNumber);
        for (const les of pubLessons) {
          totalPublished += 1;
          const prog = this.lmsProgress.get(`${student.studentId}:${les.id}`);
          const status: LmsLessonProgressStatus = prog?.status ?? 'NOT_STARTED';
          if (status === 'COMPLETED') {
            completed += 1;
          } else if (!nextLesson) {
            nextLesson = {
              courseId: course.id,
              courseTitle: course.name,
              moduleId: mod.id,
              moduleTitle: mod.title,
              lessonId: les.id,
              lessonTitle: les.title,
              contentType: les.contentType,
              watchSeconds: prog?.watchSeconds ?? 0,
              status,
            };
          }
        }
      }

      const courseAssignments = this.lmsAssignments.filter(
        (a) => a.courseId === course.id && a.isPublished
      );
      let pendingAssign = 0;
      let gradedAssign = 0;
      for (const a of courseAssignments) {
        const sub = this.lmsSubmissions.find(
          (s) => s.assignmentId === a.id && s.studentId === student.studentId
        );
        if (!sub || sub.status === 'RESUBMIT_REQUIRED') {
          pendingAssign += 1;
        } else if (sub.status === 'GRADED') {
          gradedAssign += 1;
        }
      }

      if (enr.digitalAccessStatus === 'ACTIVE') {
        totalPublishedAll += totalPublished;
        totalCompletedAll += completed;
        totalPendingAssignments += pendingAssign;
        if (!resumeLearning && nextLesson) {
          resumeLearning = nextLesson;
        }
      }

      enrolledCourses.push({
        enrollmentId: enr.id,
        enrollmentCode: enr.enrollmentCode,
        courseId: course.id,
        courseCode: course.code ?? `EE-CRS-${String(idx + 1).padStart(2, '0')}`,
        courseSlug: course.slug,
        courseTitle: course.name,
        learningMode: enr.learningMode,
        batchCode: enr.batchCode,
        digitalAccessStatus: enr.digitalAccessStatus,
        digitalAccessGranted: enr.digitalAccessStatus === 'ACTIVE',
        accessValidUntil: enr.accessValidUntil,
        totalPublishedLessons: totalPublished,
        completedLessons: completed,
        completionPercent: calcPercent(completed, totalPublished),
        pendingAssignmentsCount: pendingAssign,
        gradedAssignmentsCount: gradedAssign,
        nextLesson,
      });
    }

    // Attendance summary
    let attendedSessions = 0;
    let totalAttendanceSessions = 0;
    for (const rec of this.attendanceRecords.values()) {
      if (rec.studentId !== student.studentId) continue;
      totalAttendanceSessions += 1;
      if (rec.status === 'PRESENT' || rec.status === 'LATE') {
        attendedSessions += 1;
      }
    }

    // Fee summary
    const plans = this.feePlans.filter((p) => p.studentId === student.studentId);
    const totalFeeNetPayableInr = plans.reduce(
      (sum, p) => sum + p.netPayableInr,
      0
    );
    const totalFeePaidInr = plans.reduce((sum, p) => sum + p.paidAmountInr, 0);
    const totalFeeBalanceDueInr = plans.reduce(
      (sum, p) => sum + p.balanceDueInr,
      0
    );

    // Published academic notices scoped to student's batches/courses or ALL
    const enrolledBatchCodes = new Set(
      studentAdmissions
        .map((a) => a.enrollment?.batchCode)
        .filter((code): code is string => Boolean(code))
    );
    const nowMs = Date.now();
    const notifications: StudentDashboardNotificationDto[] = this.notices
      .filter((n) => {
        if (!n.isActive) return false;
        if (n.expiresAt) {
          const exp = Date.parse(n.expiresAt);
          if (!Number.isNaN(exp) && exp < nowMs) return false;
        }
        if (n.audience === 'ALL' || n.audience === 'STUDENTS') return true;
        if (n.audience === 'BATCH_SPECIFIC' && n.batchCode) {
          return enrolledBatchCodes.has(n.batchCode);
        }
        return false;
      })
      .sort(
        (a, b) =>
          new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      )
      .slice(0, 6)
      .map((n) => ({
        id: n.id,
        noticeCode: n.noticeCode,
        title: n.title,
        body: n.body,
        audience: n.audience,
        priority: n.priority,
        targetLabel:
          n.audience === 'BATCH_SPECIFIC'
            ? n.batchCode || n.batchName || 'Assigned Batch'
            : n.audience === 'STUDENTS'
              ? 'All Students'
              : 'Institute-Wide',
        publishedAt: n.publishedAt,
      }));

    // Upcoming assessments, issued certificates, open support tickets counts
    const studentExams = devPreviewExamsStore.listStudentExams().exams;
    const upcomingAssessmentsCount = studentExams.filter(
      (ex) => !ex.passed
    ).length;
    const issuedCertificatesCount =
      devPreviewExamsStore
        .listStudentCertificates(student.studentId)
        .certificates.filter((c) => c.status === 'VALID').length;
    const openSupportTicketsCount = this.studentSupportNotes.filter(
      (t) => t.studentId === student.studentId && t.status !== 'RESOLVED'
    ).length;

    return {
      dashboard: {
        student,
        kpis: {
          enrolledActiveCoursesCount: enrolledCourses.filter(
            (c) =>
              c.digitalAccessGranted &&
              c.digitalAccessStatus === 'ACTIVE' &&
              (!c.accessValidUntil ||
                new Date(c.accessValidUntil).getTime() >= Date.now())
          ).length,
          overallCompletionPercent: calcPercent(
            totalCompletedAll,
            totalPublishedAll
          ),
          completedLessonsCount: totalCompletedAll,
          totalPublishedLessonsCount: totalPublishedAll,
          pendingAssignmentsCount: totalPendingAssignments,
          attendancePercent: calcPercent(
            attendedSessions,
            totalAttendanceSessions
          ),
          attendedSessions,
          totalAttendanceSessions,
          totalFeeNetPayableInr,
          totalFeePaidInr,
          totalFeeBalanceDueInr,
          upcomingAssessmentsCount,
          issuedCertificatesCount,
          openSupportTicketsCount,
        },
        resumeLearning,
        enrolledCourses,
        notifications,
      },
    };
  }

  getStudentCoursePlayer(
    courseId: string,
    studentId?: string
  ): { readonly player: StudentCoursePlayerDto } {
    const student = studentId
      ? { studentId }
      : this.getDefaultPreviewStudent();
    const course = this.findPublicCourseByIdOrSlug(courseId);
    if (!course) {
      throw new Error('Course not found.');
    }
    const adm = this.admissions.find(
      (a) =>
        a.studentId === student.studentId &&
        this.matchesCourseEnrollment(a.courseSlug, course) &&
        a.enrollment
    );
    if (
      !adm ||
      !adm.enrollment ||
      adm.enrollment.digitalAccessStatus !== 'ACTIVE'
    ) {
      throw new Error(
        'DIGITAL_ACCESS_LOCKED: Active course enrolment and digital access are required to access this LMS course.'
      );
    }
    if (
      adm.enrollment.accessValidUntil &&
      new Date(adm.enrollment.accessValidUntil).getTime() < Date.now()
    ) {
      throw new Error(
        `ACCESS_EXPIRED: Your digital course access expired on ${adm.enrollment.accessValidUntil.slice(0, 10)}. Please contact the Empower Educare Academic Desk for renewal.`
      );
    }

    const enr = adm.enrollment;
    const idx = listPublicCourses().findIndex((c) => c.id === course.id);
    const publishedMods = this.lmsModules
      .filter((m) => m.courseId === course.id && m.isPublished)
      .sort((a, b) => a.moduleNumber - b.moduleNumber);

    let totalPublishedLessons = 0;
    let completedLessons = 0;

    const examInputs = devPreviewExamsStore.getCourseAssessmentsAndAttemptsForStudent(
      course.id,
      student.studentId
    );
    const courseAssignments = this.lmsAssignments.filter(
      (a) => a.courseId === course.id && a.isPublished
    );
    const studentSubs = this.lmsSubmissions.filter(
      (s) => s.courseId === course.id && s.studentId === student.studentId
    );
    const progression = evaluateCourseModuleProgressionClient({
      modules: publishedMods.map((m) => ({
        id: m.id,
        moduleNumber: m.moduleNumber,
        title: m.title,
        isPublished: m.isPublished,
      })),
      assignments: courseAssignments.map((a) => ({
        id: a.id,
        moduleId: a.moduleId,
        isPublished: a.isPublished,
      })),
      submissions: studentSubs.map((s) => ({
        assignmentId: s.assignmentId,
        status: s.status,
      })),
      assessments: examInputs.assessments,
      attempts: examInputs.attempts,
    });

    const modules: StudentCoursePlayerModuleDto[] = publishedMods.map((mod) => {
      const pubLessons = [...mod.lessons]
        .filter((l) => l.isPublished)
        .sort((a, b) => a.lessonNumber - b.lessonNumber);
      let modCompleted = 0;
      const lessons: StudentCoursePlayerLessonDto[] = pubLessons.map((les) => {
        totalPublishedLessons += 1;
        const prog = this.lmsProgress.get(`${student.studentId}:${les.id}`);
        const status: LmsLessonProgressStatus = prog?.status ?? 'NOT_STARTED';
        if (status === 'COMPLETED') {
          completedLessons += 1;
          modCompleted += 1;
        }
        const watchSeconds = prog?.watchSeconds ?? 0;
        const durationSeconds = Math.max(60, (les.durationMinutes || 1) * 60);
        const watchPercent =
          status === 'COMPLETED'
            ? 100
            : Math.min(100, Math.round((watchSeconds / durationSeconds) * 100));
        const watchThresholdMet = status === 'COMPLETED' || watchPercent >= 80;
        return {
          id: les.id,
          moduleId: les.moduleId,
          lessonNumber: les.lessonNumber,
          title: les.title,
          contentType: les.contentType,
          summary: les.summary,
          bodyMarkdown: les.bodyMarkdown,
          videoEmbedUrl: les.videoEmbedUrl,
          durationMinutes: les.durationMinutes,
          isPreview: les.isPreview,
          progress: {
            status,
            watchSeconds,
            watchPercent,
            watchThresholdMet,
            completedAt: prog?.completedAt ?? null,
            updatedAt: prog?.updatedAt ?? null,
          },
        };
      });

      const lockInfo = progression.isModuleLocked(mod.moduleNumber);

      return {
        id: mod.id,
        moduleNumber: mod.moduleNumber,
        title: mod.title,
        description: mod.description,
        completedLessons: modCompleted,
        totalLessons: lessons.length,
        isLocked: lockInfo.locked,
        lockReason: lockInfo.lockReason,
        practicalSubmitted: lockInfo.practicalSubmitted,
        moduleTestPassed: lockInfo.moduleTestPassed,
        lessons,
      };
    });

    const studyMaterials = this.lmsMaterials
      .filter((m) => m.courseId === course.id && m.isActive)
      .map((m) => ({ ...m }));

    const assignments: StudentCoursePlayerAssignmentDto[] = this.lmsAssignments
      .filter((a) => a.courseId === course.id && a.isPublished)
      .map((a) => {
        const sub = this.lmsSubmissions.find(
          (s) => s.assignmentId === a.id && s.studentId === student.studentId
        );
        return {
          id: a.id,
          assignmentCode: a.assignmentCode,
          moduleId: a.moduleId,
          moduleTitle: a.moduleTitle,
          title: a.title,
          instructions: a.instructions,
          maxMarks: a.maxMarks,
          passingMarks: a.passingMarks,
          dueDaysFromEnrolment: a.dueDaysFromEnrolment,
          submission: sub
            ? {
                id: sub.id,
                status: sub.status,
                submissionText: sub.submissionText,
                attachmentRef: sub.attachmentRef,
                marksAwarded: sub.marksAwarded,
                passed: sub.passed,
                facultyFeedback: sub.facultyFeedback,
                submittedAt: sub.submittedAt,
                gradedAt: sub.gradedAt,
              }
            : null,
        };
      });

    return {
      player: {
        enrollmentId: enr.id,
        enrollmentCode: enr.enrollmentCode,
        courseId: course.id,
        courseCode: course.code ?? `EE-CRS-${String(idx + 1).padStart(2, '0')}`,
        courseSlug: course.slug,
        courseTitle: course.name,
        learningMode: enr.learningMode,
        batchCode: enr.batchCode,
        digitalAccessStatus: enr.digitalAccessStatus,
        digitalAccessGranted: true,
        enrolledAt: enr.createdAt,
        accessValidUntil: enr.accessValidUntil,
        totalPublishedLessons,
        completedLessons,
        completionPercent: calcPercent(completedLessons, totalPublishedLessons),
        modules,
        studyMaterials,
        assignments,
      },
    };
  }

  listStudentCourseMaterials(
    courseId: string,
    studentId?: string
  ): { readonly materials: readonly LmsStudyMaterialDto[] } {
    const { player } = this.getStudentCoursePlayer(courseId, studentId);
    return { materials: player.studyMaterials };
  }

  upsertStudentLessonProgress(
    lessonId: string,
    payload: UpdateStudentLessonProgressPayload,
    studentId?: string
  ): { readonly progress: StudentLessonProgressResultDto } {
    const student = studentId
      ? (() => {
          const adm = this.admissions.find((a) => a.studentId === studentId);
          return adm
            ? {
                studentId: adm.studentId,
                studentCode: adm.studentCode,
              }
            : this.getDefaultPreviewStudent();
        })()
      : this.getDefaultPreviewStudent();

    let foundLesson: LmsLessonDto | null = null;
    for (const mod of this.lmsModules) {
      if (!mod.isPublished) continue;
      const hit = mod.lessons.find((l) => l.id === lessonId && l.isPublished);
      if (hit) {
        foundLesson = hit;
        break;
      }
    }
    if (!foundLesson) throw new Error('Published lesson not found.');

    const course = this.findPublicCourseByIdOrSlug(foundLesson.courseId);
    if (!course) throw new Error('Course not found.');
    const adm = this.admissions.find(
      (a) =>
        a.studentId === student.studentId &&
        this.matchesCourseEnrollment(a.courseSlug, course) &&
        a.enrollment &&
        a.enrollment.digitalAccessStatus === 'ACTIVE'
    );
    if (!adm || !adm.enrollment) {
      throw new Error('DIGITAL_ACCESS_LOCKED: Active enrolment required.');
    }

    const key = `${student.studentId}:${lessonId}`;
    const existing = this.lmsProgress.get(key);
    const nowIso = new Date().toISOString();
    const newlyCompleted =
      payload.status === 'COMPLETED' && existing?.status !== 'COMPLETED';
    const record: InternalLmsProgressRecord = {
      id: existing?.id ?? this.nextId(),
      studentId: student.studentId,
      enrollmentId: adm.enrollment.id,
      courseId: course.id,
      lessonId,
      status: payload.status,
      watchSeconds: Math.max(
        0,
        payload.watchSeconds ?? existing?.watchSeconds ?? 0
      ),
      completedAt:
        payload.status === 'COMPLETED'
          ? (existing?.completedAt ?? nowIso)
          : null,
      updatedAt: nowIso,
    };
    this.lmsProgress.set(key, record);

    const { player } = this.getStudentCoursePlayer(course.id, student.studentId);

    this.persistState();
    return {
      progress: {
        id: record.id,
        studentId: student.studentId,
        studentCode: student.studentCode,
        enrollmentId: adm.enrollment.id,
        enrollmentCode: adm.enrollment.enrollmentCode,
        courseId: course.id,
        lessonId,
        status: record.status,
        watchSeconds: record.watchSeconds,
        completedAt: record.completedAt,
        updatedAt: record.updatedAt,
        completedLessons: player.completedLessons,
        totalPublishedLessons: player.totalPublishedLessons,
        courseCompletionPercent: player.completionPercent,
        newlyCompleted,
      },
    };
  }

  submitStudentAssignment(
    assignmentId: string,
    payload: SubmitStudentAssignmentPayload,
    studentId?: string
  ): { readonly submission: LmsAssignmentSubmissionDto } {
    const student = studentId
      ? (() => {
          const resolvedId = this.resolveCanonicalStudentId(studentId);
          const adm = this.admissions.find((a) => a.studentId === resolvedId);
          return adm
            ? {
                studentId: adm.studentId,
                studentCode: adm.studentCode,
                fullName: adm.studentName,
              }
            : this.getDefaultPreviewStudent();
        })()
      : this.getDefaultPreviewStudent();

    const assignment = this.lmsAssignments.find(
      (a) => a.id === assignmentId && a.isPublished
    );
    if (!assignment) throw new Error('Published assignment not found.');
    if (payload.attachmentRef && payload.attachmentRef.trim()) {
      const check = validateAttachmentRefClient(payload.attachmentRef);
      if (!check.valid) {
        throw new Error(check.reason ?? 'Invalid attachment reference.');
      }
    }

    const course = this.findPublicCourseByIdOrSlug(assignment.courseId);
    if (!course) throw new Error('Course not found.');
    const adm = this.admissions.find(
      (a) =>
        a.studentId === student.studentId &&
        this.matchesCourseEnrollment(a.courseSlug, course) &&
        a.enrollment &&
        a.enrollment.digitalAccessStatus === 'ACTIVE'
    );
    if (!adm || !adm.enrollment) {
      throw new Error('DIGITAL_ACCESS_LOCKED: Active enrolment required.');
    }

    // Sequential module progression gate (matches backend)
    if (assignment.moduleId) {
      const mod = this.lmsModules.find((m) => m.id === assignment.moduleId);
      if (mod) {
        const lmsInputs = this.getLmsProgressionInputs(course.id, student.studentId);
        const examInputs =
          devPreviewExamsStore.getCourseAssessmentsAndAttemptsForStudent(
            course.id,
            student.studentId
          );
        const progression = evaluateCourseModuleProgressionClient({
          modules: lmsInputs.modules,
          assignments: lmsInputs.assignments,
          submissions: lmsInputs.submissions,
          assessments: examInputs.assessments,
          attempts: examInputs.attempts,
        });
        const lockCheck = progression.isModuleLocked(mod.moduleNumber);
        if (lockCheck.locked) {
          throw new Error(
            `MODULE_PROGRESSION_LOCKED: ${
              lockCheck.lockReason ??
              'Complete the previous module practical assignment and pass its module test (>=33%) first.'
            }`
          );
        }
      }
    }

    const nowIso = new Date().toISOString();
    const existing = this.lmsSubmissions.find(
      (s) => s.assignmentId === assignmentId && s.studentId === student.studentId
    );
    if (existing) {
      if (existing.status === 'GRADED') {
        throw new Error('This assignment has already been graded.');
      }
      existing.submissionText = payload.submissionText.trim();
      existing.attachmentRef = payload.attachmentRef?.trim() || null;
      existing.status = 'SUBMITTED';
      existing.submittedAt = nowIso;
      existing.updatedAt = nowIso;
      this.refreshAssignmentCounters(assignmentId);
      if (assignment.moduleId) {
        const mod = this.lmsModules.find((m) => m.id === assignment.moduleId);
        if (mod) {
          this.mergeStudentModuleExamRecord(student.studentId, course.id, {
            moduleNo: mod.moduleNumber,
            moduleTitle: mod.title,
            assignmentSubmitted: true,
            maxMarks: assignment.maxMarks,
            obtainedMarks: 0,
            examDate: null,
            passed: false,
          });
        }
      }
      this.persistState();
      return { submission: { ...existing } };
    }

    const idx = listPublicCourses().findIndex((c) => c.id === course.id);
    const created: Mutable<LmsAssignmentSubmissionDto> = {
      id: this.nextId(),
      assignmentId: assignment.id,
      assignmentCode: assignment.assignmentCode,
      assignmentTitle: assignment.title,
      courseId: course.id,
      courseCode: course.code ?? `EE-CRS-${String(idx + 1).padStart(2, '0')}`,
      courseTitle: course.name,
      maxMarks: assignment.maxMarks,
      passingMarks: assignment.passingMarks,
      studentId: student.studentId,
      studentCode: student.studentCode,
      studentName: student.fullName,
      enrollmentId: adm.enrollment.id,
      enrollmentCode: adm.enrollment.enrollmentCode,
      submissionText: payload.submissionText.trim(),
      attachmentRef: payload.attachmentRef?.trim() || null,
      status: 'SUBMITTED',
      marksAwarded: null,
      passed: null,
      facultyFeedback: null,
      gradedBy: null,
      gradedByLabel: null,
      submittedAt: nowIso,
      gradedAt: null,
      updatedAt: nowIso,
    };
    this.lmsSubmissions = [created, ...this.lmsSubmissions];
    this.refreshAssignmentCounters(assignmentId);
    if (assignment.moduleId) {
      const mod = this.lmsModules.find((m) => m.id === assignment.moduleId);
      if (mod) {
        this.mergeStudentModuleExamRecord(student.studentId, course.id, {
          moduleNo: mod.moduleNumber,
          moduleTitle: mod.title,
          assignmentSubmitted: true,
          maxMarks: assignment.maxMarks,
          obtainedMarks: 0,
          examDate: null,
          passed: false,
        });
      }
    }
    this.persistState();
    return { submission: { ...created } };
  }

  // ===========================================================================
  // PHASE 8.0 — DUAL-TIER DRM DEVICE BINDING & CONTENT TOKEN PREVIEW PARITY
  // ===========================================================================

  private maskPreviewDeviceId(fp: string): string {
    const clean = fp.trim();
    if (clean.length <= 8) return `DEV-${clean.slice(-4).toUpperCase()}`;
    return `${clean.slice(0, 4).toUpperCase()}••••${clean.slice(-4).toUpperCase()}`;
  }

  private maskPreviewMobile(mobile: string): string {
    const digits = mobile.replace(/\D/g, '');
    return digits.length >= 4
      ? `+91-XXXXXX${digits.slice(-4)}`
      : '+91-XXXXXX0000';
  }

  private formatPreviewIst(date: Date): string {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date)} IST`;
  }

  registerStudentDrmDevice(
    payload: {
      deviceFingerprint: string;
      deviceLabel: string;
      userAgentSummary?: string;
    },
    studentId?: string,
    maxDevices = 2
  ): LmsDrmDeviceRegistrationResultDto {
    const student = studentId
      ? this.admissions.find((a) => a.studentId === studentId)
      : this.admissions[0];
    const resolvedStudentId =
      student?.studentId ?? this.getDefaultPreviewStudent().studentId;

    const existingForStudent = this.lmsDrmDevices.filter(
      (d) => d.studentId === resolvedStudentId
    );
    const active = existingForStudent.filter((d) => d.isActive);
    const matched = existingForStudent.find(
      (d) => d.deviceFingerprint === payload.deviceFingerprint
    );
    const nowIso = new Date().toISOString();

    if (matched && matched.isActive) {
      matched.deviceLabel = payload.deviceLabel;
      matched.lastSeenAt = nowIso;
      if (payload.userAgentSummary) {
        matched.userAgentSummary = payload.userAgentSummary;
      }
      this.persistState();
      return {
        device: {
          id: matched.id,
          studentId: matched.studentId,
          deviceIdMasked: this.maskPreviewDeviceId(matched.deviceFingerprint),
          deviceLabel: matched.deviceLabel,
          userAgentSummary: matched.userAgentSummary,
          registeredAt: matched.registeredAt,
          lastSeenAt: matched.lastSeenAt,
          isActive: matched.isActive,
        },
        activeDeviceCount: active.length,
        maxDevices,
        newlyRegistered: false,
      };
    }

    if (active.length >= maxDevices) {
      const err = new Error(
        `Maximum ${maxDevices} registered devices allowed per account. Please contact Empower Educare admin to reset your device bindings.`
      ) as Error & { code?: string; status?: number };
      err.code = 'DEVICE_LIMIT_EXCEEDED';
      err.status = 403;
      throw err;
    }

    if (matched) {
      matched.deviceLabel = payload.deviceLabel;
      matched.userAgentSummary = payload.userAgentSummary ?? null;
      matched.registeredAt = nowIso;
      matched.lastSeenAt = nowIso;
      matched.isActive = true;
      this.persistState();
      return {
        device: {
          id: matched.id,
          studentId: matched.studentId,
          deviceIdMasked: this.maskPreviewDeviceId(matched.deviceFingerprint),
          deviceLabel: matched.deviceLabel,
          userAgentSummary: matched.userAgentSummary,
          registeredAt: matched.registeredAt,
          lastSeenAt: matched.lastSeenAt,
          isActive: matched.isActive,
        },
        activeDeviceCount: active.length + 1,
        maxDevices,
        newlyRegistered: true,
      };
    }

    const created = {
      id: this.nextId(),
      studentId: resolvedStudentId,
      deviceFingerprint: payload.deviceFingerprint,
      deviceLabel: payload.deviceLabel,
      userAgentSummary: payload.userAgentSummary ?? null,
      registeredAt: nowIso,
      lastSeenAt: nowIso,
      isActive: true,
    };
    this.lmsDrmDevices = [created, ...this.lmsDrmDevices];

    this.persistState();
    return {
      device: {
        id: created.id,
        studentId: created.studentId,
        deviceIdMasked: this.maskPreviewDeviceId(created.deviceFingerprint),
        deviceLabel: created.deviceLabel,
        userAgentSummary: created.userAgentSummary,
        registeredAt: created.registeredAt,
        lastSeenAt: created.lastSeenAt,
        isActive: created.isActive,
      },
      activeDeviceCount: active.length + 1,
      maxDevices,
      newlyRegistered: true,
    };
  }

  getStudentDrmDevices(studentId?: string): LmsDrmDeviceSummaryDto {
    const adm = studentId
      ? this.admissions.find((a) => a.studentId === studentId)
      : this.admissions[0];
    const fallback = this.getDefaultPreviewStudent();
    const resolvedId = adm?.studentId ?? fallback.studentId;
    const resolvedCode = adm?.studentCode ?? fallback.studentCode;
    const resolvedName = adm?.studentName ?? fallback.fullName;

    const active: LmsDrmDeviceDto[] = this.lmsDrmDevices
      .filter((d) => d.studentId === resolvedId && d.isActive)
      .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
      .map((d) => ({
        id: d.id,
        studentId: d.studentId,
        deviceIdMasked: this.maskPreviewDeviceId(d.deviceFingerprint),
        deviceLabel: d.deviceLabel,
        userAgentSummary: d.userAgentSummary,
        registeredAt: d.registeredAt,
        lastSeenAt: d.lastSeenAt,
        isActive: d.isActive,
      }));

    return {
      studentId: resolvedId,
      studentCode: resolvedCode,
      studentName: resolvedName,
      maxDevices: 2,
      activeDeviceCount: active.length,
      devices: active,
    };
  }

  resetStudentDrmDevices(
    studentId: string,
    _reason?: string
  ): LmsDrmResetResultDto {
    const adm = this.admissions.find((a) => a.studentId === studentId);
    if (!adm) throw new Error('Student profile not found.');

    let revokedCount = 0;
    for (const d of this.lmsDrmDevices) {
      if (d.studentId === studentId && d.isActive) {
        d.isActive = false;
        revokedCount += 1;
      }
    }

    this.persistState();
    return {
      studentId: adm.studentId,
      studentCode: adm.studentCode,
      revokedCount,
      resetAt: new Date().toISOString(),
    };
  }

  getDrmContentToken(
    materialId: string,
    params: {
      deviceFingerprint: string;
      deviceLabel?: string;
      studentId?: string;
      overrideTier?: LmsLicenseTier;
      partnerInstituteName?: string;
      licensedTerritory?: string;
    }
  ): { readonly drm: LmsDrmContentTokenDto } {
    const mat = this.lmsMaterials.find(
      (m) => m.id === materialId && m.isActive
    );
    if (!mat) throw new Error('Active study material not found.');

    const student = params.studentId
      ? this.admissions.find((a) => a.studentId === params.studentId)
      : this.admissions[0];
    const fallback = this.getDefaultPreviewStudent();
    const resolvedStudentId = student?.studentId ?? fallback.studentId;
    const resolvedStudentCode = student?.studentCode ?? fallback.studentCode;
    const resolvedStudentName = student?.studentName ?? fallback.fullName;
    const resolvedMobile = student?.studentMobile ?? fallback.mobile;

    const course = this.findPublicCourseByIdOrSlug(mat.courseId);
    let enrollmentAccessValidUntil: string | null = null;
    if (!params.overrideTier) {
      const matchedAdm = this.admissions.find(
        (a) =>
          a.studentId === resolvedStudentId &&
          (course
            ? this.matchesCourseEnrollment(a.courseSlug, course)
            : a.courseSlug === mat.courseId) &&
          a.enrollment
      );
      if (
        !matchedAdm ||
        !matchedAdm.enrollment ||
        matchedAdm.enrollment.digitalAccessStatus !== 'ACTIVE'
      ) {
        const err = new Error(
          'Active course enrolment is required to open this controlled study material.'
        ) as Error & { code?: string; status?: number };
        err.code = 'DIGITAL_ACCESS_LOCKED';
        err.status = 403;
        throw err;
      }
      enrollmentAccessValidUntil = matchedAdm.enrollment.accessValidUntil;
      if (
        enrollmentAccessValidUntil &&
        new Date(enrollmentAccessValidUntil).getTime() < Date.now()
      ) {
        const err = new Error(
          `Your course study-material access expired on ${enrollmentAccessValidUntil.slice(0, 10)}. Contact the Empower Educare Academic Desk to renew access.`
        ) as Error & { code?: string; status?: number };
        err.code = 'ACCESS_EXPIRED';
        err.status = 403;
        throw err;
      }
    }

    const reg = this.registerStudentDrmDevice(
      {
        deviceFingerprint: params.deviceFingerprint,
        deviceLabel: params.deviceLabel ?? 'Verified Browser Device',
      },
      resolvedStudentId,
      mat.maxDevices
    );

    const courseTitle = course?.name ?? 'Empower Educare Official Program';
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
    const vaultExpiresAt = new Date(
      now.getTime() + 14 * 24 * 60 * 60 * 1000
    ).toISOString();

    const effectiveTier = params.overrideTier ?? mat.licenseTier;
    const effectiveAllowPrint =
      effectiveTier === 'FRANCHISEE_PARTNER' &&
      (params.overrideTier ? true : mat.allowAuthorizedPrint);
    const maskedMobile = this.maskPreviewMobile(resolvedMobile);
    const timestampIst = this.formatPreviewIst(now);

    const partnerInstituteName =
      effectiveTier === 'FRANCHISEE_PARTNER'
        ? params.partnerInstituteName?.trim() ||
          'Kashi Skill Academy — Authorized Empower Educare Partner'
        : null;
    const licensedTerritory =
      effectiveTier === 'FRANCHISEE_PARTNER'
        ? params.licensedTerritory?.trim() || 'Varanasi East Zone · Batch 2026'
        : null;

    const saltSource = `${resolvedStudentId}:${mat.id}:${params.deviceFingerprint}`;
    const saltBytes = new Uint8Array(16);
    for (let i = 0; i < 16; i += 1) {
      saltBytes[i] = saltSource.charCodeAt(i % saltSource.length) ^ (i * 31);
    }
    const saltBase64 =
      typeof btoa === 'function'
        ? btoa(String.fromCharCode(...saltBytes))
        : Buffer.from(saltBytes).toString('base64');

    const drm: LmsDrmContentTokenDto = {
      contentToken: `ee-drm-preview.${mat.materialCode}.${now.getTime()}`,
      streamRef: `drm://empower-educare/vault/${mat.materialCode}/${mat.versionLabel}`,
      issuedAt: now.toISOString(),
      expiresAt,
      licensePolicy: {
        licenseTier: effectiveTier,
        allowOfflineVault: mat.allowOfflineVault,
        allowAuthorizedPrint: effectiveAllowPrint,
        maxDevices: mat.maxDevices,
        activeDeviceCount: reg.activeDeviceCount,
      },
      watermark:
        effectiveTier === 'FRANCHISEE_PARTNER'
          ? {
              licenseTier: 'FRANCHISEE_PARTNER',
              holderName: resolvedStudentName,
              holderId: resolvedStudentCode,
              maskedMobile,
              partnerInstituteName,
              licensedTerritory,
              timestampIst,
              noticeText:
                'Authorized Franchisee Partner Co-Branded Copy — Traceable Institutional License',
              watermarkLinePrimary: `${partnerInstituteName} • ${resolvedStudentCode} • ${licensedTerritory}`,
              watermarkLineSecondary: `${timestampIst} • Authorized Partner License — Traceable`,
            }
          : {
              licenseTier: 'STUDENT_INDIVIDUAL',
              holderName: resolvedStudentName,
              holderId: resolvedStudentCode,
              maskedMobile,
              partnerInstituteName: null,
              licensedTerritory: null,
              timestampIst,
              noticeText:
                'Read-Only Licensed Copy — Do Not Forward • Download, print, copy, and public sharing are disabled.',
              watermarkLinePrimary: `${resolvedStudentName} • ${maskedMobile} • ${resolvedStudentCode}`,
              watermarkLineSecondary: `${timestampIst} • Read-Only Licensed Copy — Do Not Forward`,
            },
      vaultWrapping: {
        algorithm: 'AES-GCM',
        keyLengthBits: 256,
        kdf: 'PBKDF2-SHA256',
        iterations: 120000,
        keyId: `vk_${mat.materialCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        saltBase64,
        vaultExpiresAt,
      },
      protectedDocument: {
        materialId: mat.id,
        materialCode: mat.materialCode,
        courseTitle,
        moduleTitle: mat.moduleTitle,
        title: mat.title,
        resourceType: mat.resourceType,
        versionLabel: mat.versionLabel,
        versionNotes: mat.versionNotes ?? null,
        googleDrivePreviewUrl:
          /^https:\/\/drive\.google\.com\/file\/d\/[a-zA-Z0-9_-]+\/preview$/i.test(
            mat.viewOnlyUrl.trim()
          )
            ? mat.viewOnlyUrl.trim()
            : null,
        accessValidUntil: enrollmentAccessValidUntil,
        totalPages: 3,
        pages: [
          {
            pageNumber: 1,
            heading: `${mat.title} — Official Curriculum Overview`,
            sections: [
              `Program: ${courseTitle} | Scope: ${mat.moduleTitle ?? 'Complete Course Reference'} | Revision: ${mat.versionLabel}`,
              `Document Code: ${mat.materialCode} (${mat.resourceType.replace(/_/g, ' ')}) issued by Empower Educare Academic Council, Varanasi.`,
              effectiveTier === 'FRANCHISEE_PARTNER'
                ? 'License Policy: Co-branded Franchisee Partner delivery copy with controlled watermarked printing when authorized.'
                : 'License Policy: Zero-Forward Student/Individual license bound to up to 2 verified devices. External file downloads are blocked.',
            ],
            keyTakeaway:
              'Follow the structured workflow step-by-step alongside the Empower Educare LMS lessons and practical exercises.',
          },
          {
            pageNumber: 2,
            heading: 'Practical Concepts, Step-by-Step Procedure & Standards',
            sections: [
              '1. Review foundational concepts, compliance definitions, and real-world templates before completing practical assignments.',
              '2. Reconcile every ledger entry, worksheet formula, or business workflow against the official evaluation rubric.',
              '3. Use the Encrypted Offline Vault to revise cleanly without downloading raw unprotected files to device storage.',
            ],
            keyTakeaway:
              'Consistent hands-on execution builds job-ready accuracy and prepares learners for institutional assessment.',
          },
          {
            pageNumber: 3,
            heading: 'Revision Checklist & Academic Integrity Notice',
            sections: [
              '• Complete all module practicals and submit pending assignments before the batch milestone deadline.',
              '• Every page in this reader carries a dynamic forensic watermark tied to your verified institutional identity.',
              '• Unauthorized forwarding, screenshots, or redistribution violates Empower Educare IP licensing terms.',
            ],
            keyTakeaway:
              'Authorized offline reading remains strictly encrypted inside IndexedDB and auto-purges upon expiry.',
          },
        ],
      },
    };

    return { drm };
  }

  syncOfflineVault(
    materialId: string,
    payload: { deviceFingerprint: string; deviceLabel?: string },
    studentId?: string
  ): LmsDrmOfflineVaultSyncResultDto {
    const mat = this.lmsMaterials.find(
      (m) => m.id === materialId && m.isActive
    );
    if (!mat) throw new Error('Active study material not found.');
    if (!mat.allowOfflineVault) {
      throw new Error(
        'Encrypted offline vault sync is disabled for this study material.'
      );
    }
    const reg = this.registerStudentDrmDevice(
      {
        deviceFingerprint: payload.deviceFingerprint,
        deviceLabel: payload.deviceLabel ?? 'Verified Browser Device',
      },
      studentId,
      mat.maxDevices
    );
    this.persistState();
    return {
      synced: true,
      materialCode: mat.materialCode,
      vaultExpiresAt: new Date(
        Date.now() + 14 * 24 * 60 * 60 * 1000
      ).toISOString(),
      activeDeviceCount: reg.activeDeviceCount,
      maxDevices: mat.maxDevices,
    };
  }

  // ===========================================================================
  // OUR E-BOOKS STOREFRONT, CART CHECKOUT & PARTNER WHITE-LABEL (.DOCX) STORE
  // ===========================================================================

  private notifyStorefrontUpdated(): void {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('empower:storefront-updated'));
      } catch {
        // Ignore non-DOM environments
      }
    }
  }

  listPublicEbooks(): readonly PublicEbookDto[] {
    return this.ebookCatalog
      .filter((b) => b.isActive !== false)
      .map(toPublicEbookDto);
  }

  listAdminEbooks(): readonly AuthorizedPartnerEbookDto[] {
    return this.ebookCatalog.map(toAuthorizedPartnerEbookDto);
  }

  createAdminEbook(payload: AdminUpsertEbookPayload): AuthorizedPartnerEbookDto {
    const title = payload.title.trim();
    const subtitle = payload.subtitle.trim();
    const summary = payload.summary.trim();
    if (title.length < 2) {
      throw new Error('Book title must be at least 2 characters.');
    }
    if (subtitle.length < 2) {
      throw new Error('Book subtitle must be at least 2 characters.');
    }
    if (summary.length < 10) {
      throw new Error('Short description must be at least 10 characters.');
    }
    const mrpInr = Math.round(Number(payload.mrpInr));
    const offerPriceInr = Math.round(Number(payload.offerPriceInr));
    if (!Number.isFinite(mrpInr) || mrpInr < 1) {
      throw new Error('MRP (INR) must be a valid positive number.');
    }
    if (!Number.isFinite(offerPriceInr) || offerPriceInr < 1) {
      throw new Error('Offer Price (INR) must be a valid positive number.');
    }
    if (offerPriceInr > mrpInr) {
      throw new Error('Offer Price cannot exceed MRP.');
    }

    const coverValidation = validateEbookCoverImageUrl(payload.coverImageUrl);
    if (!coverValidation.valid) {
      throw new Error(coverValidation.error || 'Invalid book cover image URL.');
    }

    const nextNum = String(this.ebookCatalog.length + 1).padStart(2, '0');
    const baseSlug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || `book-${nextNum}`;
    const slug = this.ebookCatalog.some((b) => b.slug === baseSlug)
      ? `${baseSlug}-${nextNum}`
      : baseSlug;

    const coverTheme =
      payload.coverTheme ??
      (payload.category === 'TallyPrime & Taxation'
        ? 'tally_taxation'
        : payload.category === 'Office & Excel'
          ? 'excel_office'
          : payload.category === 'Computer & Digital'
            ? 'computer_digital'
            : 'career_management');

    const toc =
      payload.tableOfContents && payload.tableOfContents.length > 0
        ? payload.tableOfContents.map((s) => s.trim()).filter(Boolean)
        : [
            `Core Foundations of ${title}`,
            'Practical Step-by-Step Lab Workflows',
            'Exam & Workplace Readiness Case Exercises',
          ];
    const highlights =
      payload.highlights && payload.highlights.length > 0
        ? payload.highlights.map((s) => s.trim()).filter(Boolean)
        : [
            'Authored for practical Indian workplace and exam mastery',
            'Includes structured step-by-step exercises & real examples',
          ];
    const sampleNote = payload.sampleNote?.trim();

    const created: InternalEbookRecord = {
      id: `ebook-${nextNum}-${Date.now().toString(36).slice(-4)}`,
      slug,
      number: nextNum,
      title,
      subtitle,
      author: payload.author?.trim() || 'Ashish Verma',
      category: payload.category,
      coverTheme,
      coverImageUrl: coverValidation.normalizedUrl,
      edition: payload.edition?.trim() || '2026 Verified Edition',
      isbn: payload.isbn?.trim() || `EE-PUB-2026-${nextNum}`,
      pages: Math.max(16, Math.round(Number(payload.pages || 180))),
      language: payload.language?.trim() || 'English (Easy Indian Context)',
      mrpInr,
      offerPriceInr,
      summary,
      highlights,
      tableOfContents: toc,
      sampleExcerpt: sampleNote ? [sampleNote] : [summary],
      protectedChapters: buildEbookProtectedChapters(title, payload.category, toc),
      relatedCourseSlug: payload.relatedCourseSlug?.trim() || 'cae-certified-accounting-executive',
      isActive: payload.isActive ?? true,
      isFeatured: payload.isFeatured ?? false,
      partnerDocxTemplate: null,
    };

    this.ebookCatalog = [...this.ebookCatalog, created];
    this.appendAdminAudit({
      action: 'ebook.created',
      resourceType: 'ebook',
      resourceId: created.id,
      metadata: {
        category: created.category,
        mrpInr: created.mrpInr,
        offerPriceInr: created.offerPriceInr,
        isActive: created.isActive,
        isFeatured: created.isFeatured,
      },
    });
    this.persistState();
    this.notifyStorefrontUpdated();
    return toAuthorizedPartnerEbookDto(created);
  }

  updateAdminEbook(
    bookId: string,
    payload: Partial<AdminUpsertEbookPayload>
  ): AuthorizedPartnerEbookDto {
    const idx = this.ebookCatalog.findIndex((b) => b.id === bookId);
    if (idx === -1) {
      throw new Error('Book not found in Empower Educare Publications catalog.');
    }
    const existing = this.ebookCatalog[idx]!;
    const title = payload.title !== undefined ? payload.title.trim() : existing.title;
    const subtitle =
      payload.subtitle !== undefined ? payload.subtitle.trim() : existing.subtitle;
    const summary =
      payload.summary !== undefined ? payload.summary.trim() : existing.summary;
    if (title.length < 2) {
      throw new Error('Book title must be at least 2 characters.');
    }
    if (subtitle.length < 2) {
      throw new Error('Book subtitle must be at least 2 characters.');
    }
    if (summary.length < 10) {
      throw new Error('Short description must be at least 10 characters.');
    }

    const mrpInr =
      payload.mrpInr !== undefined ? Math.round(Number(payload.mrpInr)) : existing.mrpInr;
    const offerPriceInr =
      payload.offerPriceInr !== undefined
        ? Math.round(Number(payload.offerPriceInr))
        : existing.offerPriceInr;
    if (!Number.isFinite(mrpInr) || mrpInr < 1) {
      throw new Error('MRP (INR) must be a valid positive number.');
    }
    if (!Number.isFinite(offerPriceInr) || offerPriceInr < 1) {
      throw new Error('Offer Price (INR) must be a valid positive number.');
    }
    if (offerPriceInr > mrpInr) {
      throw new Error('Offer Price cannot exceed MRP.');
    }

    let nextCoverImageUrl = existing.coverImageUrl;
    if (payload.coverImageUrl !== undefined) {
      const validation = validateEbookCoverImageUrl(payload.coverImageUrl);
      if (!validation.valid) {
        throw new Error(validation.error || 'Invalid book cover image URL.');
      }
      nextCoverImageUrl = validation.normalizedUrl;
    }

    const nextSampleExcerpt =
      payload.sampleNote !== undefined
        ? payload.sampleNote.trim()
          ? [payload.sampleNote.trim()]
          : existing.sampleExcerpt
        : existing.sampleExcerpt;

    const updated: InternalEbookRecord = {
      ...existing,
      title,
      subtitle,
      author: payload.author !== undefined ? payload.author.trim() || existing.author : existing.author,
      category: payload.category ?? existing.category,
      coverTheme: payload.coverTheme ?? existing.coverTheme,
      coverImageUrl: nextCoverImageUrl,
      edition: payload.edition !== undefined ? payload.edition.trim() || existing.edition : existing.edition,
      isbn: payload.isbn !== undefined ? payload.isbn.trim() || existing.isbn : existing.isbn,
      pages:
        payload.pages !== undefined
          ? Math.max(16, Math.round(Number(payload.pages || existing.pages)))
          : existing.pages,
      language:
        payload.language !== undefined
          ? payload.language.trim() || existing.language
          : existing.language,
      mrpInr,
      offerPriceInr,
      summary,
      sampleExcerpt: nextSampleExcerpt,
      highlights: payload.highlights ?? existing.highlights,
      tableOfContents: payload.tableOfContents ?? existing.tableOfContents,
      relatedCourseSlug:
        payload.relatedCourseSlug !== undefined
          ? payload.relatedCourseSlug.trim() || existing.relatedCourseSlug
          : existing.relatedCourseSlug,
      isActive: payload.isActive ?? existing.isActive,
      isFeatured: payload.isFeatured ?? existing.isFeatured,
    };

    this.ebookCatalog[idx] = updated;
    this.appendAdminAudit({
      action: 'ebook.updated',
      resourceType: 'ebook',
      resourceId: updated.id,
      metadata: {
        category: updated.category,
        mrpInr: updated.mrpInr,
        offerPriceInr: updated.offerPriceInr,
        isActive: updated.isActive,
        isFeatured: updated.isFeatured,
        hasCustomCover: Boolean(updated.coverImageUrl),
      },
    });
    this.persistState();
    this.notifyStorefrontUpdated();
    return toAuthorizedPartnerEbookDto(updated);
  }

  assignAdminPartnerDocxTemplate(
    bookId: string,
    payload: { fileName: string; partnerCode?: string; notes?: string | null }
  ): AuthorizedPartnerEbookDto {
    const idx = this.ebookCatalog.findIndex((b) => b.id === bookId);
    if (idx === -1) {
      throw new Error('Book not found in Empower Educare Publications catalog.');
    }
    const fileValidation = validatePartnerDocxTemplateFileName(payload.fileName);
    if (!fileValidation.valid || !fileValidation.normalizedName) {
      throw new Error(
        fileValidation.error || 'Invalid white-label .docx template filename.'
      );
    }
    const partnerCode = (payload.partnerCode?.trim() || 'EE-ADMIN-WL').toUpperCase();
    const updated: InternalEbookRecord = {
      ...this.ebookCatalog[idx]!,
      partnerDocxTemplate: {
        fileName: fileValidation.normalizedName,
        updatedAt: new Date().toISOString(),
        updatedByPartnerCode: partnerCode,
        notes: payload.notes?.trim() || null,
      },
    };
    this.ebookCatalog[idx] = updated;
    this.appendAdminAudit({
      action: 'ebook.whitelabel_docx.attach',
      resourceType: 'ebook',
      resourceId: bookId,
      metadata: {
        partnerCode,
        templateFileName: fileValidation.normalizedName,
      },
    });
    this.persistState();
    this.notifyStorefrontUpdated();
    return toAuthorizedPartnerEbookDto(updated);
  }

  clearAdminPartnerDocxTemplate(bookId: string): AuthorizedPartnerEbookDto {
    const idx = this.ebookCatalog.findIndex((b) => b.id === bookId);
    if (idx === -1) {
      throw new Error('Book not found in Empower Educare Publications catalog.');
    }
    const updated: InternalEbookRecord = {
      ...this.ebookCatalog[idx]!,
      partnerDocxTemplate: null,
    };
    this.ebookCatalog[idx] = updated;
    this.appendAdminAudit({
      action: 'ebook.whitelabel_docx.removed',
      resourceType: 'ebook',
      resourceId: bookId,
      metadata: { bookId },
    });
    this.persistState();
    this.notifyStorefrontUpdated();
    return toAuthorizedPartnerEbookDto(updated);
  }

  getFounderProfile(): FounderProfileData {
    return {
      ...this.founderProfile,
      bioParagraphs: [...this.founderProfile.bioParagraphs],
      varanasiHighlights: [...this.founderProfile.varanasiHighlights],
      qualifications: this.founderProfile.qualifications.map((q) => ({ ...q })),
      milestones: this.founderProfile.milestones.map((m) => ({ ...m })),
      ventures: this.founderProfile.ventures.map((v) => ({ ...v })),
      featuredBooks: this.founderProfile.featuredBooks.map((b) => ({ ...b })),
    };
  }

  updateFounderProfile(payload: Partial<FounderProfileData>): FounderProfileData {
    const sanitized = sanitizeFounderProfileInput(payload, this.founderProfile);
    this.founderProfile = sanitized;

    // Also keep the cms-founder page hero fields synchronized
    const founderCms = this.cmsPagesMap.get('cms-founder');
    if (founderCms) {
      const nextContent = {
        ...founderCms.draftContent,
        heroEyebrow: sanitized.eyebrow,
        heroTitle: sanitized.headline,
        heroSubtitle: sanitized.subtitle,
      };
      this.cmsPagesMap.set('cms-founder', {
        ...founderCms,
        status: 'published',
        lockVersion: founderCms.lockVersion + 1,
        draftContent: nextContent,
        publishedContent: nextContent,
        publishedAt: sanitized.updatedAt,
        updatedAt: sanitized.updatedAt,
      });
    }

    this.appendAdminAudit({
      action: 'cms.founder_profile_updated',
      resourceType: 'cms_founder_profile',
      resourceId: 'founder-ashish-verma',
      metadata: {
        qualificationsCount: sanitized.qualifications.length,
        milestonesCount: sanitized.milestones.length,
        venturesCount: sanitized.ventures.length,
        featuredBooksCount: sanitized.featuredBooks.length,
      },
    });
    this.persistState();
    this.notifyStorefrontUpdated();
    return this.getFounderProfile();
  }

  verifyPartnerWhiteLabelAccess(partnerCode: string): boolean {
    const normalized = partnerCode.trim().toUpperCase();
    return AUTHORIZED_PREVIEW_PARTNER_CODES.includes(normalized);
  }

  listAuthorizedPartnerEbooks(
    partnerCode: string
  ): readonly AuthorizedPartnerEbookDto[] {
    if (!this.verifyPartnerWhiteLabelAccess(partnerCode)) {
      throw new Error(
        'Unauthorized partner/admin code. White-label .docx templates are restricted to authorized partners and administrators.'
      );
    }
    return this.ebookCatalog.map(toAuthorizedPartnerEbookDto);
  }

  updateEbookCoverImage(
    bookId: string,
    rawCoverUrl: string | null,
    partnerCode: string
  ): AuthorizedPartnerEbookDto {
    if (!this.verifyPartnerWhiteLabelAccess(partnerCode)) {
      throw new Error('Unauthorized partner/admin code.');
    }
    const idx = this.ebookCatalog.findIndex((b) => b.id === bookId);
    if (idx === -1) {
      throw new Error('Book not found in Empower Educare Publications catalog.');
    }
    const validation = validateEbookCoverImageUrl(rawCoverUrl);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid book cover image URL.');
    }
    const updated: InternalEbookRecord = {
      ...this.ebookCatalog[idx]!,
      coverImageUrl: validation.normalizedUrl,
    };
    this.ebookCatalog[idx] = updated;
    this.appendAdminAudit({
      action: 'ebook.cover.update',
      resourceType: 'ebook',
      resourceId: bookId,
      metadata: {
        partnerCode: partnerCode.trim().toUpperCase(),
        hasCustomCover: Boolean(validation.normalizedUrl),
      },
    });
    this.persistState();
    return toAuthorizedPartnerEbookDto(updated);
  }

  attachPartnerDocxTemplate(
    bookId: string,
    payload: {
      partnerCode: string;
      fileName: string;
      notes?: string;
    }
  ): AuthorizedPartnerEbookDto {
    if (!this.verifyPartnerWhiteLabelAccess(payload.partnerCode)) {
      throw new Error(
        'Partner white-label .docx templates are restricted to authorized partner/admin workflows.'
      );
    }
    const idx = this.ebookCatalog.findIndex((b) => b.id === bookId);
    if (idx === -1) {
      throw new Error('Book not found in Empower Educare Publications catalog.');
    }
    const fileValidation = validatePartnerDocxTemplateFileName(payload.fileName);
    if (!fileValidation.valid || !fileValidation.normalizedName) {
      throw new Error(
        fileValidation.error || 'Invalid white-label .docx template filename.'
      );
    }
    const updated: InternalEbookRecord = {
      ...this.ebookCatalog[idx]!,
      partnerDocxTemplate: {
        fileName: fileValidation.normalizedName,
        updatedAt: new Date().toISOString(),
        updatedByPartnerCode: payload.partnerCode.trim().toUpperCase(),
        notes: payload.notes?.trim() || null,
      },
    };
    this.ebookCatalog[idx] = updated;
    this.appendAdminAudit({
      action: 'ebook.whitelabel_docx.attach',
      resourceType: 'ebook',
      resourceId: bookId,
      metadata: {
        partnerCode: payload.partnerCode.trim().toUpperCase(),
        templateFileName: fileValidation.normalizedName,
      },
    });
    this.persistState();
    return toAuthorizedPartnerEbookDto(updated);
  }

  completeEbookOrder(payload: {
    buyerName: string;
    buyerMobile: string;
    buyerEmail: string;
    paymentMethod: EbookPaymentMethod;
    paymentReference?: string;
    couponCode?: string;
    items: readonly { readonly bookId: string; readonly quantity: number }[];
  }): EbookOrderRecord {
    const buyerName = payload.buyerName.trim();
    const cleanedMobile = payload.buyerMobile.replace(/\D/g, '').slice(-10);
    const buyerEmail = payload.buyerEmail.trim().toLowerCase();

    if (buyerName.length < 2) {
      throw new Error('Please enter the buyer’s full name.');
    }
    if (!/^[6-9]\d{9}$/.test(cleanedMobile)) {
      throw new Error(
        'Please enter a valid 10-digit Indian mobile number (+91).'
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
      throw new Error('Please enter a valid email address for your receipt.');
    }
    if (!payload.items.length) {
      throw new Error('Your shopping bag is empty.');
    }

    const orderItems: EbookOrderItemDto[] = [];
    let totalMrpInr = 0;
    let totalOfferInr = 0;
    let totalQty = 0;

    for (const reqItem of payload.items) {
      const qty = Math.max(1, Math.min(20, Math.floor(reqItem.quantity || 1)));
      const book = this.ebookCatalog.find((b) => b.id === reqItem.bookId);
      if (!book) {
        throw new Error('One or more books in your bag could not be found.');
      }
      const lineTotalInr = book.offerPriceInr * qty;
      totalMrpInr += book.mrpInr * qty;
      totalOfferInr += lineTotalInr;
      totalQty += qty;
      orderItems.push({
        bookId: book.id,
        bookTitle: book.title,
        quantity: qty,
        mrpInr: book.mrpInr,
        offerPriceInr: book.offerPriceInr,
        lineTotalInr,
      });
    }

    const couponEval = evaluateEbookCoupon(
      payload.couponCode ?? '',
      totalOfferInr,
      totalQty
    );
    const couponDiscountInr = couponEval.valid ? couponEval.discountInr : 0;
    const catalogueSavingsInr = Math.max(0, totalMrpInr - totalOfferInr);
    const netPayableInr = Math.max(0, totalOfferInr - couponDiscountInr);

    this.ebookOrderSeq += 1;
    const orderNumber = `EE-BK-2026-${String(this.ebookOrderSeq).padStart(4, '0')}`;
    const paymentRef =
      payload.paymentReference?.trim() ||
      (payload.paymentMethod === 'UPI_QR'
        ? `UPI-${Date.now().toString().slice(-8)}`
        : `RZP-${Date.now().toString().slice(-8)}`);

    const order: EbookOrderRecord = {
      id: this.nextId(),
      orderNumber,
      createdAt: new Date().toISOString(),
      buyerName,
      buyerMobile: `+91 ${cleanedMobile}`,
      buyerEmail,
      paymentMethod: payload.paymentMethod,
      paymentReference: paymentRef,
      couponCode: couponEval.valid ? couponEval.normalizedCode : null,
      totalMrpInr,
      catalogueSavingsInr,
      couponDiscountInr,
      netPayableInr,
      status: 'PAID_UNLOCKED',
      items: orderItems,
    };

    this.ebookOrders.unshift(order);
    if (order.couponCode && couponDiscountInr > 0) {
      const matchedIdx = this.marketingCoupons.findIndex(
        (c) => c.code === order.couponCode
      );
      const matchedCoupon = matchedIdx >= 0 ? this.marketingCoupons[matchedIdx]! : null;
      if (matchedCoupon && matchedIdx >= 0) {
        this.marketingCoupons[matchedIdx] = {
          ...matchedCoupon,
          usedCount: matchedCoupon.usedCount + 1,
          updatedAt: order.createdAt,
        };
      }
      this.marketingCouponRedemptions.unshift({
        id: this.nextId(),
        couponId: matchedCoupon?.id ?? `custom-${order.couponCode.toLowerCase()}`,
        couponCode: order.couponCode,
        orderOrAdmissionRef: order.orderNumber,
        customerName: order.buyerName,
        scope: 'EBOOKS',
        orderSubtotalInr: totalOfferInr,
        discountInr: couponDiscountInr,
        redeemedAt: order.createdAt,
        sourceChannel: 'Our e-Books Store',
      });
    }
    this.appendAdminAudit({
      action: 'ebook.order.completed',
      resourceType: 'ebook_order',
      resourceId: order.id,
      metadata: {
        orderNumber,
        itemCount: orderItems.length,
        netPayableInr,
        paymentMethod: payload.paymentMethod,
      },
    });
    this.persistState();
    return order;
  }

  listEbookOrders(): readonly EbookOrderRecord[] {
    return [...this.ebookOrders];
  }

  getUnlockedEbookIds(): readonly string[] {
    const ids = new Set<string>();
    for (const order of this.ebookOrders) {
      if (order.status !== 'PAID_UNLOCKED') continue;
      for (const item of order.items) {
        ids.add(item.bookId);
      }
    }
    return Array.from(ids);
  }

  getProtectedEbookAccess(bookId: string): UnlockedEbookAccessDto {
    const matchingOrder = this.ebookOrders.find(
      (o) =>
        o.status === 'PAID_UNLOCKED' &&
        o.items.some((item) => item.bookId === bookId)
    );
    if (!matchingOrder) {
      throw new Error(
        'Protected e-book access requires a completed purchase. Complete checkout to unlock view-only chapters.'
      );
    }
    const book = this.ebookCatalog.find((b) => b.id === bookId);
    if (!book) {
      throw new Error('Book record not found.');
    }
    return {
      bookId: book.id,
      bookTitle: book.title,
      orderNumber: matchingOrder.orderNumber,
      buyerName: matchingOrder.buyerName,
      buyerMobile: matchingOrder.buyerMobile,
      unlockedAt: matchingOrder.createdAt,
      chapters: book.protectedChapters,
    };
  }

  // ===========================================================================
  // STEP 3B — ONLINE/UPI FEE SUBMISSIONS, PROGRESSION SYNC & PLACEMENT REQUESTS
  // ===========================================================================

  private resolveCanonicalStudentId(studentId: string): string {
    if (
      this.studentProfiles.has(studentId) ||
      this.admissions.some((a) => a.studentId === studentId)
    ) {
      return studentId;
    }
    const hexMatch = /^00000000-0000-4000-8000-([0-9a-f]{12})$/i.exec(
      studentId
    );
    if (hexMatch) {
      const seq = Number.parseInt(hexMatch[1]!, 16);
      if (Number.isFinite(seq)) {
        const canonical = makeUuid(seq);
        if (
          this.studentProfiles.has(canonical) ||
          this.admissions.some((a) => a.studentId === canonical)
        ) {
          return canonical;
        }
      }
    }
    return studentId;
  }

  getLmsProgressionInputs(courseId: string, studentId: string) {
    const resolvedStudentId = this.resolveCanonicalStudentId(studentId);
    const modules = this.lmsModules
      .filter((m) => m.courseId === courseId && m.isPublished)
      .map((m) => ({
        id: m.id,
        moduleNumber: m.moduleNumber,
        title: m.title,
        isPublished: m.isPublished,
      }));
    const assignments = this.lmsAssignments
      .filter((a) => a.courseId === courseId && a.isPublished)
      .map((a) => ({
        id: a.id,
        moduleId: a.moduleId,
        isPublished: a.isPublished,
      }));
    const submissions = this.lmsSubmissions
      .filter(
        (s) => s.courseId === courseId && s.studentId === resolvedStudentId
      )
      .map((s) => ({
        assignmentId: s.assignmentId,
        status: s.status,
      }));
    return { modules, assignments, submissions };
  }

  private mergeStudentModuleExamRecord(
    studentId: string,
    courseId: string,
    record: ReconciledModuleExamRecord
  ): void {
    const upsertList = (
      existing: readonly ReconciledModuleExamRecord[] | undefined
    ) => {
      const list = [...(existing ?? [])];
      const idx = list.findIndex((item) => item.moduleNo === record.moduleNo);
      if (idx >= 0) {
        const prev = list[idx]!;
        list[idx] = {
          ...prev,
          moduleTitle: record.moduleTitle || prev.moduleTitle,
          assignmentSubmitted:
            record.assignmentSubmitted || prev.assignmentSubmitted,
          maxMarks: Math.max(prev.maxMarks, record.maxMarks),
          obtainedMarks:
            record.examDate !== null ? record.obtainedMarks : prev.obtainedMarks,
          examDate: record.examDate ?? prev.examDate,
          passed: record.passed || prev.passed,
        };
      } else {
        list.push(record);
      }
      list.sort((a, b) => a.moduleNo - b.moduleNo);
      const graded = list.filter((r) => r.examDate !== null && r.maxMarks > 0);
      const totalObtained = graded.reduce((s, r) => s + r.obtainedMarks, 0);
      const totalMax = graded.reduce((s, r) => s + r.maxMarks, 0);
      const overallPercentage =
        totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : null;
      return { records: list, overallPercentage };
    };

    const prof = this.studentProfiles.get(studentId);
    if (prof) {
      const merged = upsertList(prof.moduleExamRecordsJson);
      this.studentProfiles.set(studentId, {
        ...prof,
        moduleExamRecordsJson: merged.records,
        ...(merged.overallPercentage !== null
          ? { overallPercentage: merged.overallPercentage }
          : {}),
        updatedAt: new Date().toISOString(),
      });
    }

    const course = this.findPublicCourseByIdOrSlug(courseId);
    this.admissions = this.admissions.map((adm) => {
      if (adm.studentId !== studentId) return adm;
      if (course && !this.matchesCourseEnrollment(adm.courseSlug, course)) {
        return adm;
      }
      const merged = upsertList(adm.moduleExamRecordsJson);
      return {
        ...adm,
        moduleExamRecordsJson: merged.records,
        ...(merged.overallPercentage !== null
          ? { overallPercentage: merged.overallPercentage }
          : {}),
        updatedAt: new Date().toISOString(),
      };
    });
  }

  syncStudentModuleExamScore(input: {
    readonly studentId: string;
    readonly courseId: string;
    readonly moduleNumber: number;
    readonly scoreObtained: number;
    readonly maxScore: number;
    readonly passed: boolean;
  }): void {
    const resolvedStudentId = this.resolveCanonicalStudentId(input.studentId);
    const mod = this.lmsModules.find(
      (m) => m.courseId === input.courseId && m.moduleNumber === input.moduleNumber
    );
    this.mergeStudentModuleExamRecord(resolvedStudentId, input.courseId, {
      moduleNo: input.moduleNumber,
      moduleTitle: mod?.title ?? `Module ${input.moduleNumber}`,
      assignmentSubmitted: true,
      maxMarks: input.maxScore,
      obtainedMarks: input.scoreObtained,
      examDate: todayIsoDate(),
      passed: input.passed,
    });
    this.persistState();
  }

  submitPublicFeePayment(
    payload: PublicFeePaymentSubmitPayload
  ): PublicFeePaymentSubmitResponse {
    const studentName = payload.studentName.trim();
    const cleanedDigits = payload.mobile.replace(/\D/g, '').slice(-10);
    const utr = payload.utrOrReference.trim();

    if (studentName.length < 2) {
      throw new Error('Please enter the student’s full name.');
    }
    if (!/^[6-9]\d{9}$/.test(cleanedDigits)) {
      throw new Error(
        'Please enter a valid 10-digit Indian mobile number (+91).'
      );
    }
    if (!Number.isFinite(payload.amountInr) || payload.amountInr < 1) {
      throw new Error('Payment amount must be greater than ₹0.');
    }
    if (utr.length < 6) {
      throw new Error(
        'Valid UTR / Transaction Reference (at least 6 characters) is required.'
      );
    }

    const codeQuery = payload.studentOrAdmissionId?.trim().toLowerCase() ?? '';
    const matchedAdm = this.admissions.find(
      (a) =>
        (codeQuery &&
          (a.studentCode.toLowerCase() === codeQuery ||
            a.admissionNumber.toLowerCase() === codeQuery ||
            a.enrollment?.enrollmentCode.toLowerCase() === codeQuery)) ||
        a.studentMobile.replace(/\D/g, '').slice(-10) === cleanedDigits
    );
    const matchedPlan = matchedAdm
      ? this.feePlans.find(
          (p) =>
            p.studentId === matchedAdm.studentId && p.balanceDueInr > 0
        ) ?? this.feePlans.find((p) => p.studentId === matchedAdm.studentId)
      : undefined;

    this.paySubSeq += 1;
    const now = new Date();
    const nowIso = now.toISOString();
    const submissionRef = `EE-PAY-${now.getUTCFullYear()}-${String(this.paySubSeq).padStart(5, '0')}`;

    const entry: Mutable<FeePaymentSubmissionDto> = {
      id: this.nextId(),
      submissionRef,
      paymentMethod: payload.paymentMethod,
      studentOrAdmissionId: payload.studentOrAdmissionId?.trim() || null,
      matchedStudentId: matchedAdm?.studentId ?? null,
      matchedFeePlanId: matchedPlan?.id ?? null,
      studentName,
      mobile: `+91 ${cleanedDigits}`,
      courseSlug: payload.courseSlug.trim(),
      courseTitle: payload.courseTitle.trim(),
      amountInr: Math.round(payload.amountInr),
      utrOrReference: utr,
      gatewayOrderId: payload.gatewayOrderId?.trim() || null,
      gatewayPaymentId: payload.gatewayPaymentId?.trim() || null,
      gatewaySignatureVerified: false,
      paymentDate: payload.paymentDate || todayIsoDate(),
      notes: payload.notes?.trim() || null,
      status: 'PENDING_VERIFICATION',
      verifiedBy: null,
      verifiedByLabel: null,
      verifiedAt: null,
      verificationRemark: null,
      issuedReceiptId: null,
      issuedReceiptNumber: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.paymentSubmissions.unshift(entry);
    this.appendAdminAudit({
      action: 'fee.online_submission_recorded',
      resourceType: 'fee_payment_submission',
      resourceId: entry.id,
      metadata: {
        submissionRef,
        paymentMethod: entry.paymentMethod,
        amountInr: entry.amountInr,
        status: entry.status,
      },
    });
    this.persistState();

    const submittedAtIst = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(now) + ' IST';

    return {
      ok: true,
      submissionRef,
      status: 'PENDING_VERIFICATION',
      gatewaySignatureVerified: false,
      submittedAtIst,
      deduplicated: false,
    };
  }

  listFeePaymentSubmissions(
    params: ListFeePaymentSubmissionsParams = {}
  ): PaginatedResponse<FeePaymentSubmissionDto> {
    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = this.paymentSubmissions.filter((item) => {
      if (params.status && item.status !== params.status) return false;
      if (params.paymentMethod && item.paymentMethod !== params.paymentMethod) {
        return false;
      }
      if (search) {
        return (
          item.submissionRef.toLowerCase().includes(search) ||
          item.studentName.toLowerCase().includes(search) ||
          item.utrOrReference.toLowerCase().includes(search) ||
          (item.studentOrAdmissionId ?? '').toLowerCase().includes(search) ||
          item.courseTitle.toLowerCase().includes(search)
        );
      }
      return true;
    });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 25;
    return {
      items: filtered
        .slice((page - 1) * pageSize, page * pageSize)
        .map((s) => ({ ...s })),
      total: filtered.length,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    };
  }

  verifyFeePaymentSubmission(
    submissionId: string,
    payload: VerifyFeePaymentSubmissionPayload
  ): {
    readonly submission: FeePaymentSubmissionDto;
    readonly receipt: FeePaymentReceiptDto | null;
    readonly feePlan: StudentFeePlanDto | null;
  } {
    const target = this.paymentSubmissions.find((s) => s.id === submissionId);
    if (!target) {
      throw new Error('Online / UPI payment submission not found.');
    }
    if (target.status !== 'PENDING_VERIFICATION') {
      throw new Error(
        `Submission ${target.submissionRef} has already been marked ${target.status}.`
      );
    }
    if (
      payload.decision === 'REJECTED' &&
      (!payload.verificationRemark || payload.verificationRemark.trim().length < 5)
    ) {
      throw new Error(
        'Provide a clear rejection remark (at least 5 characters) when rejecting a payment.'
      );
    }

    const nowIso = new Date().toISOString();
    let receipt: FeePaymentReceiptDto | null = null;
    let feePlan: StudentFeePlanDto | null = null;

    if (payload.decision === 'VERIFIED' && payload.issueReceipt !== false) {
      const targetPlanId = payload.feePlanId || target.matchedFeePlanId;
      if (targetPlanId) {
        const plan = this.feePlans.find((p) => p.id === targetPlanId);
        if (plan) {
          const paymentMode =
            target.paymentMethod === 'RAZORPAY' ? 'RAZORPAY' : 'UPI';
          const recorded = this.recordFeePayment({
            feePlanId: plan.id,
            feeComponent: 'COMBINED',
            amountInr: Math.min(target.amountInr, Math.max(1, plan.balanceDueInr || target.amountInr)),
            paymentMode,
            transactionRef: target.utrOrReference,
            paymentDate: target.paymentDate,
            remarks: `Verified ${target.paymentMethod} (${target.submissionRef}). ${payload.verificationRemark ?? ''}`.trim(),
          });
          receipt = recorded.receipt;
          feePlan = recorded.feePlan;
        }
      }
    }

    target.status = payload.decision;
    target.verifiedBy = DEV_PREVIEW_ADMIN_USER.id;
    target.verifiedByLabel = DEV_PREVIEW_ADMIN_USER.displayName;
    target.verifiedAt = nowIso;
    target.verificationRemark = payload.verificationRemark?.trim() || null;
    target.issuedReceiptId = receipt?.id ?? null;
    target.issuedReceiptNumber = receipt?.receiptNumber ?? null;
    target.updatedAt = nowIso;

    this.appendAdminAudit({
      action: 'fee.online_submission_verified',
      resourceType: 'fee_payment_submission',
      resourceId: target.id,
      metadata: {
        submissionRef: target.submissionRef,
        decision: target.status,
        amountInr: target.amountInr,
        receiptNumber: target.issuedReceiptNumber,
      },
    });
    this.persistState();
    return { submission: { ...target }, receipt, feePlan };
  }

  submitPublicPlacementRequest(
    payload: PublicPlacementRequestPayload
  ): PublicPlacementRequestResponse {
    const fullName = payload.fullName.trim();
    const cleanedDigits = payload.mobile.replace(/\D/g, '').slice(-10);
    if (fullName.length < 2) {
      throw new Error('Please enter your full name.');
    }
    if (!/^[6-9]\d{9}$/.test(cleanedDigits)) {
      throw new Error('Please enter a valid 10-digit Indian mobile number (+91).');
    }

    const nowIso = new Date().toISOString();
    const track = payload.learningTrack ?? 'CLASSROOM';
    const roleLabel = payload.preferredRole?.trim() || 'Accounts / Back-Office Role';
    const studentCodeInput = payload.studentOrAdmissionCode?.trim() || '';

    const messageParts = [
      `Placement Assistance Request (${track} Track)`,
      `Preferred Role: ${roleLabel}`,
      studentCodeInput ? `Student/Admission ID: ${studentCodeInput}` : null,
      payload.notes?.trim() ? `Notes: ${payload.notes.trim()}` : null,
    ].filter(Boolean);

    const learningMode: 'Online' | 'Classroom' | 'Hybrid' =
      track === 'ONLINE'
        ? 'Online'
        : track === 'HYBRID'
          ? 'Hybrid'
          : 'Classroom';

    const createdLead = this.createCrmLead({
      fullName,
      mobile: `+91 ${cleanedDigits}`,
      email: payload.email?.trim() || null,
      cityOrArea: payload.cityOrArea?.trim() || 'Varanasi',
      courseTitle: roleLabel,
      learningMode,
      source: 'CAREER_PLACEMENT_CELL',
      sourceDetail: 'Jobs & Placement Cell (/jobs)',
      priority: 'HIGH',
      message: messageParts.join(' · '),
    });

    // Also sync into matching Student 360° Job Placement tab if student/admission ID or mobile matches
    let studentSynced = false;
    const codeLower = studentCodeInput.toLowerCase();
    const matchedAdm = this.admissions.find(
      (a) =>
        (codeLower &&
          (a.studentCode.toLowerCase() === codeLower ||
            a.admissionNumber.toLowerCase() === codeLower)) ||
        a.studentMobile.replace(/\D/g, '').slice(-10) === cleanedDigits
    );
    if (matchedAdm) {
      const existingProf = this.studentProfiles.get(matchedAdm.studentId);
      const nextPlacement = {
        companyName: existingProf?.placementDetails?.companyName ?? null,
        location:
          existingProf?.placementDetails?.location ??
          (payload.cityOrArea?.trim() || 'Varanasi'),
        jobRole: existingProf?.placementDetails?.jobRole ?? roleLabel,
        salary: existingProf?.placementDetails?.salary ?? null,
        placementDate: existingProf?.placementDetails?.placementDate ?? null,
        status:
          existingProf?.placementDetails?.status === 'PLACED'
            ? ('PLACED' as const)
            : ('INTERVIEWING' as const),
      };
      if (existingProf) {
        this.studentProfiles.set(matchedAdm.studentId, {
          ...existingProf,
          placementDetails: nextPlacement,
          updatedAt: nowIso,
        });
      }
      this.admissions = this.admissions.map((a) =>
        a.studentId === matchedAdm.studentId
          ? { ...a, placementDetails: nextPlacement, updatedAt: nowIso }
          : a
      );
      studentSynced = true;
      this.persistState();
    }

    return {
      ok: true,
      enquiryRef: createdLead.lead.leadRef,
      requestRef: createdLead.lead.leadRef,
      deduplicated: false,
      submittedAtIso: nowIso,
      studentSynced,
    };
  }

  // =========================================================================
  // PARTNER PORTAL (/partner) — PARTNER-SCOPED & PERMISSION-BOUNDED METHODS
  // =========================================================================

  listPreviewPartnerAccountsSummary(): ReadonlyArray<{
    readonly id: string;
    readonly partnerCode: string;
    readonly centerName: string;
    readonly city: string;
    readonly status: PartnerAccountStatus;
    readonly registeredEmail: string;
  }> {
    return this.partnerAccounts.map((acct) => ({
      id: acct.id,
      partnerCode: acct.partnerCode,
      centerName: acct.centerName,
      city: acct.city,
      status: acct.status,
      registeredEmail: acct.registeredEmail,
    }));
  }

  authenticatePartnerPreview(
    partnerCode: string,
    registeredEmail: string
  ): PartnerAccountRecord {
    const normalizedCode = partnerCode.trim().toUpperCase();
    const normalizedEmail = registeredEmail.trim().toLowerCase();
    const matched = this.partnerAccounts.find(
      (acct) =>
        acct.partnerCode.toUpperCase() === normalizedCode &&
        acct.registeredEmail.toLowerCase() === normalizedEmail
    );
    if (!matched) {
      throw new Error(
        'Partner credentials did not match any registered Empower Educare study center. Check your Partner Code and registered email.'
      );
    }
    return { ...matched };
  }

  lookupPartnerApplicationStatus(
    partnerCode: string,
    registeredEmail: string
  ): {
    readonly partnerCode: string;
    readonly centerName: string;
    readonly city: string;
    readonly status: PartnerAccountStatus;
    readonly applicationSubmittedAt: string;
    readonly agreementNumber: string | null;
    readonly validUntil: string | null;
    readonly statusReason: string | null;
  } {
    const acct = this.authenticatePartnerPreview(partnerCode, registeredEmail);
    return {
      partnerCode: acct.partnerCode,
      centerName: acct.centerName,
      city: acct.city,
      status: acct.status,
      applicationSubmittedAt: acct.applicationSubmittedAt,
      agreementNumber: acct.agreement.agreementNumber,
      validUntil: acct.agreement.validUntil,
      statusReason: acct.agreement.statusReason,
    };
  }

  registerPartnerApplication(payload: {
    readonly centerName: string;
    readonly directorName: string;
    readonly registeredEmail: string;
    readonly contactPhone: string;
    readonly city: string;
    readonly state: string;
    readonly addressLine: string;
    readonly interestNote?: string;
  }): PartnerAccountRecord {
    const centerName = sanitizePartnerText(payload.centerName, 120);
    const directorName = sanitizePartnerText(payload.directorName, 100);
    const registeredEmail = payload.registeredEmail.trim().toLowerCase();
    const cleanedDigits = payload.contactPhone.replace(/\D/g, '').slice(-10);
    const city = sanitizePartnerText(payload.city, 60);
    const state = sanitizePartnerText(payload.state || 'Uttar Pradesh', 60);
    const addressLine = sanitizePartnerText(payload.addressLine, 220);

    if (centerName.length < 3) {
      throw new Error('Please enter your Center / Institute name (minimum 3 characters).');
    }
    if (directorName.length < 2) {
      throw new Error('Please enter the Center Director / Coordinator name.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registeredEmail)) {
      throw new Error('Please enter a valid partner email address.');
    }
    if (cleanedDigits.length < 10) {
      throw new Error('Please enter a valid 10-digit contact mobile number.');
    }
    if (city.length < 2 || addressLine.length < 6) {
      throw new Error('Please provide your city and complete center address.');
    }

    const duplicate = this.partnerAccounts.find(
      (acct) => acct.registeredEmail.toLowerCase() === registeredEmail
    );
    if (duplicate) {
      throw new Error(
        `An account or application is already registered for ${registeredEmail} (${duplicate.partnerCode}). Sign in or check your application status.`
      );
    }

    const nowIso = new Date().toISOString();
    this.partnerAppSeq += 1;
    const partnerCode = `EE-PTR-APP-${String(this.partnerAppSeq).padStart(2, '0')}`;
    const formattedPhone = `+91 ${cleanedDigits.slice(0, 5)} ${cleanedDigits.slice(5)}`;

    const created: PartnerAccountRecord = {
      id: this.nextId(),
      partnerCode,
      centerName,
      directorName,
      registeredEmail,
      contactPhone: formattedPhone,
      city,
      state,
      addressLine,
      joinedYear: new Date().getFullYear(),
      status: 'PENDING_APPROVAL',
      applicationSubmittedAt: nowIso,
      agreement: {
        agreementNumber: null,
        agreementType: 'New Center Application (Under Verification)',
        effectiveFrom: null,
        validUntil: null,
        whiteLabelEntitled: false,
        authorizedTerritory: `${city}, ${state}`,
        statusReason:
          'Application received via Partner Portal. Verification and onboarding review are handled by Empower Educare Varanasi.',
        lastReviewedAt: nowIso,
      },
      branding: {
        displayInstituteName: centerName,
        territoryLine: `${city}, ${state} (Application Pending)`,
        centerSupportPhone: formattedPhone,
        websiteOrContactLine: `${city} Center Desk`,
        accentHex: '#174A85',
        logoUrl: null,
        coBrandFooterStamp: `${centerName} (${partnerCode}) · Pending Authorization`,
        updatedAt: nowIso,
      },
      authorizedCourseSlugs: [],
    };

    this.partnerAccounts = [created, ...this.partnerAccounts];

    // Also record as a non-breaking partner enquiry in central CRM
    this.createCrmLead({
      fullName: directorName,
      mobile: `+91 ${cleanedDigits}`,
      email: registeredEmail,
      cityOrArea: `${city}, ${state}`,
      courseTitle: 'Authorized Study Center / Franchise Partnership',
      learningMode: 'Hybrid',
      source: 'PARTNER',
      sourceDetail: `Partner Portal Application (${partnerCode})`,
      priority: 'HIGH',
      message: [
        `Center: ${centerName}`,
        `Code: ${partnerCode}`,
        payload.interestNote ? sanitizePartnerText(payload.interestNote, 240) : null,
      ]
        .filter(Boolean)
        .join(' · '),
    });

    this.appendAdminAudit({
      action: 'partner.application.registered',
      resourceType: 'partner_account',
      resourceId: created.id,
      metadata: { partnerCode: created.partnerCode, city: created.city },
    });

    this.persistState();
    return { ...created };
  }

  getPartnerScopedAccount(partnerId: string): PartnerAccountRecord {
    const matched = this.partnerAccounts.find((acct) => acct.id === partnerId);
    if (!matched) {
      throw new Error('Partner account not found or session expired.');
    }
    return { ...matched };
  }

  listPartnerScopedOrders(partnerId: string): readonly PartnerOrderRecord[] {
    // Strictly scoped to this partnerId only — never leaks other partners' orders
    return this.partnerOrders
      .filter((order) => order.partnerId === partnerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createPartnerScopedOrder(
    partnerId: string,
    payload: {
      readonly itemCode: string;
      readonly title: string;
      readonly itemType: PartnerOrderItemType;
      readonly quantity: number;
      readonly partnerNotes?: string;
    }
  ): PartnerOrderRecord {
    const account = this.getPartnerScopedAccount(partnerId);
    const caps = evaluatePartnerCapabilities(account);
    if (!caps.canPlaceMaterialOrders) {
      throw new Error(
        `New material orders are restricted while your partner account status is "${account.status}".`
      );
    }

    const title = sanitizePartnerText(payload.title, 160);
    const itemCode = sanitizePartnerText(payload.itemCode, 40).toUpperCase();
    const quantity = Math.floor(Number(payload.quantity));
    if (!title || !itemCode) {
      throw new Error('Select a valid course kit or study material item.');
    }
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 500) {
      throw new Error('Order quantity must be between 1 and 500 units.');
    }
    if (payload.itemType === 'WHITELABEL_DIGITAL_KIT' && !caps.canAccessWhiteLabelDocx) {
      throw new Error(
        'White-label digital kit requisitions require an active white-label agreement entitlement.'
      );
    }

    const nowIso = new Date().toISOString();
    this.partnerOrderSeq += 1;
    const orderNumber = `EE-PORD-${new Date().getFullYear()}-${String(this.partnerOrderSeq).padStart(4, '0')}`;

    const created: PartnerOrderRecord = {
      id: this.nextId(),
      orderNumber,
      partnerId: account.id,
      partnerCode: account.partnerCode,
      createdAt: nowIso,
      updatedAt: nowIso,
      status: 'SUBMITTED',
      items: [
        {
          itemCode,
          title,
          itemType: payload.itemType,
          quantity,
        },
      ],
      dispatchAddress: account.addressLine,
      dispatchReference: null,
      billingNote:
        'Requisition logged. Official institutional invoice and dispatch schedule will be confirmed by the Varanasi Publications Desk.',
      partnerNotes: payload.partnerNotes ? sanitizePartnerText(payload.partnerNotes, 260) : null,
    };

    this.partnerOrders = [created, ...this.partnerOrders];
    this.appendAdminAudit({
      action: 'partner.order.submitted',
      resourceType: 'partner_order',
      resourceId: created.id,
      metadata: {
        partnerCode: account.partnerCode,
        orderNumber: created.orderNumber,
        itemType: payload.itemType,
        quantity,
      },
    });
    this.persistState();
    return created;
  }

  listPartnerScopedSupportTickets(partnerId: string): readonly PartnerSupportTicketRecord[] {
    return this.partnerSupportTickets
      .filter((t) => t.partnerId === partnerId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  createPartnerScopedSupportTicket(
    partnerId: string,
    payload: {
      readonly category: PartnerSupportCategory;
      readonly subject: string;
      readonly message: string;
    }
  ): PartnerSupportTicketRecord {
    const account = this.getPartnerScopedAccount(partnerId);
    const subject = sanitizePartnerText(payload.subject, 140);
    const message = sanitizePartnerText(payload.message, 1200);
    if (subject.length < 4) {
      throw new Error('Please enter a short request subject (minimum 4 characters).');
    }
    if (message.length < 10) {
      throw new Error('Please describe your request clearly (minimum 10 characters).');
    }

    const nowIso = new Date().toISOString();
    this.partnerTicketSeq += 1;
    const ticketNumber = `EE-PSUP-${new Date().getFullYear()}-${String(this.partnerTicketSeq).padStart(4, '0')}`;

    const created: PartnerSupportTicketRecord = {
      id: this.nextId(),
      ticketNumber,
      partnerId: account.id,
      partnerCode: account.partnerCode,
      category: payload.category,
      subject,
      status: 'OPEN',
      createdAt: nowIso,
      updatedAt: nowIso,
      messages: [
        {
          id: this.nextId(),
          senderRole: 'PARTNER',
          senderName: account.directorName,
          message,
          createdAt: nowIso,
        },
      ],
    };

    this.partnerSupportTickets = [created, ...this.partnerSupportTickets];
    this.appendAdminAudit({
      action: 'partner.support.created',
      resourceType: 'partner_support_ticket',
      resourceId: created.id,
      metadata: {
        partnerCode: account.partnerCode,
        ticketNumber: created.ticketNumber,
        category: created.category,
      },
    });
    this.persistState();
    return created;
  }

  replyPartnerScopedSupportTicket(
    partnerId: string,
    ticketId: string,
    rawMessage: string
  ): PartnerSupportTicketRecord {
    const account = this.getPartnerScopedAccount(partnerId);
    const idx = this.partnerSupportTickets.findIndex((t) => t.id === ticketId);
    if (idx === -1) {
      throw new Error('Support request not found.');
    }
    const existing = this.partnerSupportTickets[idx]!;
    if (existing.partnerId !== partnerId) {
      throw new Error('Access denied: You can only reply to your own center support requests.');
    }
    const message = sanitizePartnerText(rawMessage, 1200);
    if (message.length < 4) {
      throw new Error('Reply message must be at least 4 characters.');
    }

    const nowIso = new Date().toISOString();
    const updated: PartnerSupportTicketRecord = {
      ...existing,
      status: existing.status === 'RESOLVED' ? 'OPEN' : existing.status,
      updatedAt: nowIso,
      messages: [
        ...existing.messages,
        {
          id: this.nextId(),
          senderRole: 'PARTNER',
          senderName: account.directorName,
          message,
          createdAt: nowIso,
        },
      ],
    };

    this.partnerSupportTickets[idx] = updated;
    this.persistState();
    return updated;
  }

  updatePartnerScopedBranding(
    partnerId: string,
    payload: {
      readonly displayInstituteName: string;
      readonly territoryLine: string;
      readonly centerSupportPhone: string;
      readonly websiteOrContactLine: string;
      readonly accentHex: string;
      readonly logoUrl: string | null;
      readonly coBrandFooterStamp: string;
    }
  ): PartnerAccountRecord {
    const idx = this.partnerAccounts.findIndex((acct) => acct.id === partnerId);
    if (idx === -1) {
      throw new Error('Partner account not found.');
    }
    const existing = this.partnerAccounts[idx]!;
    const caps = evaluatePartnerCapabilities(existing);
    if (!caps.canEditBranding) {
      throw new Error(
        `Branding controls are locked while your partner account status is "${existing.status}".`
      );
    }

    const displayInstituteName = sanitizePartnerText(payload.displayInstituteName, 120);
    const territoryLine = sanitizePartnerText(payload.territoryLine, 140);
    const centerSupportPhone = sanitizePartnerText(payload.centerSupportPhone, 40);
    const websiteOrContactLine = sanitizePartnerText(payload.websiteOrContactLine, 120);
    const coBrandFooterStamp = sanitizePartnerText(payload.coBrandFooterStamp, 200);

    if (displayInstituteName.length < 3) {
      throw new Error('Co-branded institute display name must be at least 3 characters.');
    }

    const accentHex = PARTNER_ALLOWED_ACCENT_HEXES.includes(payload.accentHex)
      ? payload.accentHex
      : existing.branding.accentHex;

    const logoCheck = validateSafeHttpsLogoUrl(payload.logoUrl);
    if (!logoCheck.valid) {
      throw new Error(logoCheck.error ?? 'Invalid center logo URL.');
    }

    const nowIso = new Date().toISOString();
    const updated: PartnerAccountRecord = {
      ...existing,
      // Explicitly preserve agreement, status, and authorization fields (partner cannot self-approve or escalate privileges)
      branding: {
        displayInstituteName,
        territoryLine: territoryLine || existing.branding.territoryLine,
        centerSupportPhone: centerSupportPhone || existing.contactPhone,
        websiteOrContactLine: websiteOrContactLine || existing.branding.websiteOrContactLine,
        accentHex,
        logoUrl: logoCheck.normalizedUrl,
        coBrandFooterStamp:
          coBrandFooterStamp ||
          `${displayInstituteName} (${existing.partnerCode}) · Empower Educare Academic Partner`,
        updatedAt: nowIso,
      },
    };

    this.partnerAccounts[idx] = updated;
    this.appendAdminAudit({
      action: 'partner.branding.updated',
      resourceType: 'partner_account',
      resourceId: existing.id,
      metadata: {
        partnerCode: existing.partnerCode,
        hasLogoUrl: Boolean(logoCheck.normalizedUrl),
      },
    });
    this.persistState();
    return { ...updated };
  }

  listPartnerScopedWhiteLabelEbooks(partnerId: string): readonly AuthorizedPartnerEbookDto[] {
    const account = this.getPartnerScopedAccount(partnerId);
    const caps = evaluatePartnerCapabilities(account);
    if (!caps.canAccessWhiteLabelDocx) {
      throw new Error(
        'White-label .docx study templates require an Active partner agreement with white-label entitlement.'
      );
    }
    return this.ebookCatalog.map(toAuthorizedPartnerEbookDto);
  }

  attachPartnerScopedDocxTemplate(
    partnerId: string,
    bookId: string,
    payload: { readonly fileName: string; readonly notes?: string }
  ): AuthorizedPartnerEbookDto {
    const account = this.getPartnerScopedAccount(partnerId);
    const caps = evaluatePartnerCapabilities(account);
    if (!caps.canAccessWhiteLabelDocx) {
      throw new Error(
        'White-label .docx customization is restricted to Active white-label entitled partners.'
      );
    }
    const idx = this.ebookCatalog.findIndex((b) => b.id === bookId);
    if (idx === -1) {
      throw new Error('Study manual not found in Empower Educare Publications catalog.');
    }
    const fileValidation = validatePartnerDocxTemplateFileName(payload.fileName);
    if (!fileValidation.valid || !fileValidation.normalizedName) {
      throw new Error(
        fileValidation.error || 'Only valid .docx white-label template filenames are accepted.'
      );
    }
    const updated: InternalEbookRecord = {
      ...this.ebookCatalog[idx]!,
      partnerDocxTemplate: {
        fileName: fileValidation.normalizedName,
        updatedAt: new Date().toISOString(),
        updatedByPartnerCode: account.partnerCode,
        notes: payload.notes ? sanitizePartnerText(payload.notes, 240) : null,
      },
    };
    this.ebookCatalog[idx] = updated;
    this.appendAdminAudit({
      action: 'partner.whitelabel_docx.attached',
      resourceType: 'ebook',
      resourceId: bookId,
      metadata: {
        partnerCode: account.partnerCode,
        templateFileName: fileValidation.normalizedName,
      },
    });
    this.persistState();
    return toAuthorizedPartnerEbookDto(updated);
  }

  // ===========================================================================
  // HR & STAFF MANAGEMENT MODULE (ISOLATED FROM FINANCE AUDIT LEDGER)
  // ===========================================================================

  listHrStaff(filters?: {
    readonly search?: string;
    readonly department?: HrDepartment | 'ALL';
    readonly status?: HrStaffStatus | 'ALL';
  }): readonly HrStaffProfileRecord[] {
    const q = (filters?.search ?? '').trim().toLowerCase();
    return this.hrStaffProfiles
      .filter((staff) => {
        if (filters?.department && filters.department !== 'ALL' && staff.department !== filters.department) {
          return false;
        }
        if (filters?.status && filters.status !== 'ALL' && staff.status !== filters.status) {
          return false;
        }
        if (!q) return true;
        return (
          staff.fullName.toLowerCase().includes(q) ||
          staff.staffCode.toLowerCase().includes(q) ||
          staff.roleTitle.toLowerCase().includes(q) ||
          staff.qualification.toLowerCase().includes(q) ||
          staff.specialization.toLowerCase().includes(q)
        );
      })
      .map((s) => ({
        ...s,
        assignedBatchCodes: [...s.assignedBatchCodes],
        assignedResponsibilities: [...s.assignedResponsibilities],
        documents: s.documents.map((d) => ({ ...d })),
      }));
  }

  createHrStaff(payload: {
    readonly fullName: string;
    readonly roleTitle: string;
    readonly department: HrDepartment;
    readonly email: string;
    readonly phone: string;
    readonly qualification: string;
    readonly specialization?: string;
    readonly joiningDate: string;
    readonly employmentType?: HrEmploymentType;
    readonly status?: HrStaffStatus;
    readonly monthlyBaseSalaryInr: number;
    readonly assignedBatchCodes?: readonly string[];
    readonly assignedResponsibilities?: readonly string[];
  }): HrStaffProfileRecord {
    const fullName = sanitizeHrText(payload.fullName, 120);
    const roleTitle = sanitizeHrText(payload.roleTitle, 120);
    const email = sanitizeHrText(payload.email, 120).toLowerCase();
    const phone = sanitizeHrText(payload.phone, 24);
    const qualification = sanitizeHrText(payload.qualification, 140);
    const specialization = sanitizeHrText(payload.specialization ?? '', 180);

    if (fullName.length < 2) throw new Error('Staff full name is required.');
    if (roleTitle.length < 2) throw new Error('Role or designation is required.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid staff email address.');
    }
    if (phone.replace(/\D/g, '').length < 10) {
      throw new Error('Enter a valid 10-digit staff contact number.');
    }
    if (
      containsSensitiveGovIdPattern(
        `${fullName} ${roleTitle} ${qualification} ${specialization}`
      )
    ) {
      throw new Error(
        'Do not enter sensitive government ID numbers (Aadhaar/PAN/Passport) in HR profiles.'
      );
    }

    const monthlyBaseSalaryInr = Math.max(0, Math.round(Number(payload.monthlyBaseSalaryInr) || 0));
    this.hrStaffSeq += 1;
    const id = this.nextId();
    const staffCode = `EE-STF-${String(this.hrStaffSeq).padStart(3, '0')}`;
    const now = new Date().toISOString();

    const assignedBatchCodes = Array.from(
      new Set(
        (payload.assignedBatchCodes ?? [])
          .map((b) => sanitizeHrText(b, 40))
          .filter(Boolean)
      )
    );
    const assignedResponsibilities = (payload.assignedResponsibilities ?? [])
      .map((r) => sanitizeHrText(r, 180))
      .filter((r) => r.length > 0 && !containsSensitiveGovIdPattern(r));

    const record: HrStaffProfileRecord = {
      id,
      staffCode,
      fullName,
      roleTitle,
      department: payload.department,
      email,
      phone,
      qualification: qualification || 'Graduate',
      specialization: specialization || roleTitle,
      joiningDate: payload.joiningDate || getTodayIstDateString(),
      employmentType: payload.employmentType ?? 'FULL_TIME',
      status: payload.status ?? 'ACTIVE',
      monthlyBaseSalaryInr,
      assignedBatchCodes,
      assignedResponsibilities,
      documents: createDefaultHrDocumentChecklist(id, false),
      createdAt: now,
      updatedAt: now,
    };

    this.hrStaffProfiles.unshift(record);
    this.appendAdminAudit({
      action: 'hr.staff.created',
      resourceType: 'hr_staff',
      resourceId: record.id,
      metadata: {
        staffCode: record.staffCode,
        department: record.department,
        status: record.status,
      },
    });
    this.persistState();
    return { ...record };
  }

  updateHrStaff(
    staffId: string,
    payload: {
      readonly fullName?: string;
      readonly roleTitle?: string;
      readonly department?: HrDepartment;
      readonly email?: string;
      readonly phone?: string;
      readonly qualification?: string;
      readonly specialization?: string;
      readonly employmentType?: HrEmploymentType;
      readonly status?: HrStaffStatus;
      readonly monthlyBaseSalaryInr?: number;
      readonly assignedBatchCodes?: readonly string[];
      readonly assignedResponsibilities?: readonly string[];
    }
  ): HrStaffProfileRecord {
    const idx = this.hrStaffProfiles.findIndex((s) => s.id === staffId);
    if (idx === -1) throw new Error('Staff profile not found.');
    const existing = this.hrStaffProfiles[idx]!;

    const nextFullName =
      payload.fullName !== undefined
        ? sanitizeHrText(payload.fullName, 120)
        : existing.fullName;
    const nextRoleTitle =
      payload.roleTitle !== undefined
        ? sanitizeHrText(payload.roleTitle, 120)
        : existing.roleTitle;
    const nextQualification =
      payload.qualification !== undefined
        ? sanitizeHrText(payload.qualification, 140)
        : existing.qualification;
    const nextSpecialization =
      payload.specialization !== undefined
        ? sanitizeHrText(payload.specialization, 180)
        : existing.specialization;

    if (
      containsSensitiveGovIdPattern(
        `${nextFullName} ${nextRoleTitle} ${nextQualification} ${nextSpecialization}`
      )
    ) {
      throw new Error(
        'Do not enter sensitive government ID numbers (Aadhaar/PAN/Passport) in HR profiles.'
      );
    }

    const updated: HrStaffProfileRecord = {
      ...existing,
      fullName: nextFullName || existing.fullName,
      roleTitle: nextRoleTitle || existing.roleTitle,
      department: payload.department ?? existing.department,
      email:
        payload.email !== undefined
          ? sanitizeHrText(payload.email, 120).toLowerCase()
          : existing.email,
      phone:
        payload.phone !== undefined
          ? sanitizeHrText(payload.phone, 24)
          : existing.phone,
      qualification: nextQualification || existing.qualification,
      specialization: nextSpecialization,
      employmentType: payload.employmentType ?? existing.employmentType,
      status: payload.status ?? existing.status,
      monthlyBaseSalaryInr:
        payload.monthlyBaseSalaryInr !== undefined
          ? Math.max(0, Math.round(Number(payload.monthlyBaseSalaryInr) || 0))
          : existing.monthlyBaseSalaryInr,
      assignedBatchCodes:
        payload.assignedBatchCodes !== undefined
          ? Array.from(
              new Set(
                payload.assignedBatchCodes
                  .map((b) => sanitizeHrText(b, 40))
                  .filter(Boolean)
              )
            )
          : existing.assignedBatchCodes,
      assignedResponsibilities:
        payload.assignedResponsibilities !== undefined
          ? payload.assignedResponsibilities
              .map((r) => sanitizeHrText(r, 180))
              .filter((r) => r.length > 0 && !containsSensitiveGovIdPattern(r))
          : existing.assignedResponsibilities,
      updatedAt: new Date().toISOString(),
    };

    this.hrStaffProfiles[idx] = updated;
    this.appendAdminAudit({
      action: 'hr.staff.updated',
      resourceType: 'hr_staff',
      resourceId: updated.id,
      metadata: {
        staffCode: updated.staffCode,
        status: updated.status,
        batchesAssigned: updated.assignedBatchCodes.length,
      },
    });
    this.persistState();
    return { ...updated };
  }

  updateHrStaffDocument(
    staffId: string,
    documentId: string,
    payload: {
      readonly status?: HrDocumentStatus;
      readonly linkUrl?: string | null;
      readonly notes?: string | null;
    }
  ): HrStaffProfileRecord {
    const idx = this.hrStaffProfiles.findIndex((s) => s.id === staffId);
    if (idx === -1) throw new Error('Staff profile not found.');
    const existing = this.hrStaffProfiles[idx]!;

    const linkCheck = validateSafeHrDocumentUrl(payload.linkUrl);
    if (!linkCheck.valid) {
      throw new Error(linkCheck.error ?? 'Invalid HR document link.');
    }
    const cleanNotes =
      payload.notes !== undefined && payload.notes !== null
        ? sanitizeHrText(payload.notes, 200)
        : null;
    if (cleanNotes && containsSensitiveGovIdPattern(cleanNotes)) {
      throw new Error(
        'Do not store sensitive government ID numbers in HR document notes.'
      );
    }

    const now = new Date().toISOString();
    let matched = false;
    const nextDocs: HrStaffDocumentItem[] = existing.documents.map((doc) => {
      if (doc.id !== documentId) return doc;
      matched = true;
      const nextStatus = payload.status ?? doc.status;
      return {
        ...doc,
        status: nextStatus,
        linkUrl:
          payload.linkUrl !== undefined ? linkCheck.normalizedUrl : doc.linkUrl,
        notes: payload.notes !== undefined ? cleanNotes : doc.notes,
        verifiedAt: nextStatus === 'VERIFIED' ? doc.verifiedAt ?? now : null,
      };
    });

    if (!matched) throw new Error('HR document checklist item not found.');

    const updated: HrStaffProfileRecord = {
      ...existing,
      documents: nextDocs,
      updatedAt: now,
    };
    this.hrStaffProfiles[idx] = updated;
    this.appendAdminAudit({
      action: 'hr.document.updated',
      resourceType: 'hr_staff',
      resourceId: updated.id,
      metadata: { staffCode: updated.staffCode, documentId },
    });
    this.persistState();
    return { ...updated };
  }

  addHrStaffDocument(
    staffId: string,
    payload: {
      readonly label: string;
      readonly category: HrDocumentCategory;
      readonly status?: HrDocumentStatus;
      readonly linkUrl?: string | null;
      readonly notes?: string | null;
    }
  ): HrStaffProfileRecord {
    const idx = this.hrStaffProfiles.findIndex((s) => s.id === staffId);
    if (idx === -1) throw new Error('Staff profile not found.');
    const existing = this.hrStaffProfiles[idx]!;

    const label = sanitizeHrText(payload.label, 120);
    if (label.length < 2) throw new Error('Document label is required.');
    const cleanNotes = payload.notes ? sanitizeHrText(payload.notes, 200) : null;
    if (
      containsSensitiveGovIdPattern(label) ||
      (cleanNotes && containsSensitiveGovIdPattern(cleanNotes))
    ) {
      throw new Error(
        'Sensitive government IDs (Aadhaar/PAN/Passport/Voter ID) are excluded from HR records.'
      );
    }
    const linkCheck = validateSafeHrDocumentUrl(payload.linkUrl);
    if (!linkCheck.valid) {
      throw new Error(linkCheck.error ?? 'Invalid HR document link.');
    }

    const now = new Date().toISOString();
    const status: HrDocumentStatus = payload.status ?? 'PENDING';
    const newDoc: HrStaffDocumentItem = {
      id: this.nextId(),
      label,
      category: payload.category,
      status,
      linkUrl: linkCheck.normalizedUrl,
      verifiedAt: status === 'VERIFIED' ? now : null,
      notes: cleanNotes,
    };

    const updated: HrStaffProfileRecord = {
      ...existing,
      documents: [...existing.documents, newDoc],
      updatedAt: now,
    };
    this.hrStaffProfiles[idx] = updated;
    this.appendAdminAudit({
      action: 'hr.document.added',
      resourceType: 'hr_staff',
      resourceId: updated.id,
      metadata: { staffCode: updated.staffCode, category: newDoc.category },
    });
    this.persistState();
    return { ...updated };
  }

  listHrAttendance(filters?: {
    readonly attendanceDate?: string;
    readonly staffId?: string;
  }): readonly HrAttendanceRecord[] {
    return this.hrAttendanceRecords
      .filter((rec) => {
        if (filters?.attendanceDate && rec.attendanceDate !== filters.attendanceDate) {
          return false;
        }
        if (filters?.staffId && rec.staffId !== filters.staffId) {
          return false;
        }
        return true;
      })
      .map((r) => ({ ...r }));
  }

  markHrAttendance(payload: {
    readonly staffId: string;
    readonly attendanceDate: string;
    readonly status: HrAttendanceStatus;
    readonly checkInTime?: string | null;
    readonly checkOutTime?: string | null;
    readonly remarks?: string | null;
  }): HrAttendanceRecord {
    const staff = this.hrStaffProfiles.find((s) => s.id === payload.staffId);
    if (!staff) throw new Error('Staff profile not found.');

    const attendanceDate = payload.attendanceDate || getTodayIstDateString();
    const now = new Date().toISOString();
    const remarks = payload.remarks ? sanitizeHrText(payload.remarks, 220) : null;

    const existingIdx = this.hrAttendanceRecords.findIndex(
      (r) => r.staffId === staff.id && r.attendanceDate === attendanceDate
    );

    const record: HrAttendanceRecord = {
      id: existingIdx >= 0 ? this.hrAttendanceRecords[existingIdx]!.id : this.nextId(),
      staffId: staff.id,
      staffCode: staff.staffCode,
      staffName: staff.fullName,
      attendanceDate,
      status: payload.status,
      checkInTime: payload.checkInTime?.trim() || null,
      checkOutTime: payload.checkOutTime?.trim() || null,
      remarks,
      markedBy: DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      this.hrAttendanceRecords[existingIdx] = record;
    } else {
      this.hrAttendanceRecords.unshift(record);
    }

    this.appendAdminAudit({
      action: 'hr.attendance.marked',
      resourceType: 'hr_attendance',
      resourceId: record.id,
      metadata: {
        staffCode: staff.staffCode,
        attendanceDate,
        status: payload.status,
      },
    });
    this.persistState();
    return { ...record };
  }

  listHrLeaves(filters?: {
    readonly status?: HrLeaveStatus | 'ALL';
    readonly staffId?: string;
  }): readonly HrLeaveRequestRecord[] {
    return this.hrLeaveRequests
      .filter((lv) => {
        if (filters?.status && filters.status !== 'ALL' && lv.status !== filters.status) {
          return false;
        }
        if (filters?.staffId && lv.staffId !== filters.staffId) return false;
        return true;
      })
      .map((l) => ({ ...l }));
  }

  createHrLeaveRequest(payload: {
    readonly staffId: string;
    readonly leaveType: HrLeaveType;
    readonly fromDate: string;
    readonly toDate: string;
    readonly reason: string;
  }): HrLeaveRequestRecord {
    const staff = this.hrStaffProfiles.find((s) => s.id === payload.staffId);
    if (!staff) throw new Error('Select a valid staff member.');
    const reason = sanitizeHrText(payload.reason, 280);
    if (reason.length < 3) throw new Error('Provide a brief leave reason.');

    const fromMs = Date.parse(payload.fromDate);
    const toMs = Date.parse(payload.toDate);
    if (Number.isNaN(fromMs) || Number.isNaN(toMs) || toMs < fromMs) {
      throw new Error('Leave "To Date" must be on or after "From Date".');
    }
    const totalDays = Math.max(
      1,
      Math.round((toMs - fromMs) / (24 * 60 * 60 * 1000)) + 1
    );

    this.hrLeaveSeq += 1;
    const record: HrLeaveRequestRecord = {
      id: this.nextId(),
      requestNumber: `EE-LV-2026-${String(this.hrLeaveSeq).padStart(3, '0')}`,
      staffId: staff.id,
      staffCode: staff.staffCode,
      staffName: staff.fullName,
      department: staff.department,
      leaveType: payload.leaveType,
      fromDate: payload.fromDate,
      toDate: payload.toDate,
      totalDays,
      reason,
      status: 'PENDING',
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: new Date().toISOString(),
    };

    this.hrLeaveRequests.unshift(record);
    this.appendAdminAudit({
      action: 'hr.leave.created',
      resourceType: 'hr_leave',
      resourceId: record.id,
      metadata: {
        requestNumber: record.requestNumber,
        staffCode: staff.staffCode,
        totalDays,
      },
    });
    this.persistState();
    return { ...record };
  }

  reviewHrLeaveRequest(
    leaveId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNote?: string
  ): HrLeaveRequestRecord {
    const idx = this.hrLeaveRequests.findIndex((l) => l.id === leaveId);
    if (idx === -1) throw new Error('Leave request not found.');
    const existing = this.hrLeaveRequests[idx]!;
    const now = new Date().toISOString();

    const updated: HrLeaveRequestRecord = {
      ...existing,
      status: decision,
      reviewedBy: DEV_PREVIEW_ADMIN_USER.displayName,
      reviewedAt: now,
      reviewNote: reviewNote ? sanitizeHrText(reviewNote, 240) : null,
    };
    this.hrLeaveRequests[idx] = updated;

    // If approved and covers today, mark today's attendance as ON_LEAVE cleanly
    const today = getTodayIstDateString();
    if (
      decision === 'APPROVED' &&
      updated.fromDate <= today &&
      updated.toDate >= today
    ) {
      this.markHrAttendance({
        staffId: updated.staffId,
        attendanceDate: today,
        status: 'ON_LEAVE',
        remarks: `Approved ${updated.leaveType.toLowerCase()} leave (${updated.requestNumber})`,
      });
    }

    this.appendAdminAudit({
      action: `hr.leave.${decision.toLowerCase()}`,
      resourceType: 'hr_leave',
      resourceId: updated.id,
      metadata: {
        requestNumber: updated.requestNumber,
        staffCode: updated.staffCode,
      },
    });
    this.persistState();
    return { ...updated };
  }

  listHrPayroll(filters?: {
    readonly payMonth?: string;
    readonly status?: HrPayrollStatus | 'ALL';
  }): readonly HrPayrollRecord[] {
    return this.hrPayrollRecords
      .filter((p) => {
        if (filters?.payMonth && p.payMonth !== filters.payMonth) return false;
        if (filters?.status && filters.status !== 'ALL' && p.status !== filters.status) {
          return false;
        }
        return true;
      })
      .map((p) => ({ ...p }));
  }

  createHrPayrollRecord(payload: {
    readonly staffId: string;
    readonly payMonth: string;
    readonly workingDays: number;
    readonly presentDays: number;
    readonly baseSalaryInr?: number;
    readonly allowancesInr?: number;
    readonly deductionsInr?: number;
    readonly paymentMode: HrPayrollPaymentMode;
    readonly notes?: string;
  }): HrPayrollRecord {
    const staff = this.hrStaffProfiles.find((s) => s.id === payload.staffId);
    if (!staff) throw new Error('Select a valid staff member.');

    const payMonth = payload.payMonth || getCurrentIstMonthString();
    const workingDays = Math.max(1, Math.min(31, Math.round(Number(payload.workingDays) || 26)));
    const presentDays = Math.max(
      0,
      Math.min(workingDays, Math.round(Number(payload.presentDays) || workingDays))
    );
    const baseSalaryInr = Math.max(
      0,
      Math.round(Number(payload.baseSalaryInr ?? staff.monthlyBaseSalaryInr) || 0)
    );
    const allowancesInr = Math.max(0, Math.round(Number(payload.allowancesInr) || 0));
    const deductionsInr = Math.max(0, Math.round(Number(payload.deductionsInr) || 0));
    const netPayableInr = Math.max(0, baseSalaryInr + allowancesInr - deductionsInr);

    this.hrPayrollSeq += 1;
    const now = new Date().toISOString();
    const record: HrPayrollRecord = {
      id: this.nextId(),
      payrollRef: `EE-PAY-${payMonth}-${String(this.hrPayrollSeq).padStart(3, '0')}`,
      staffId: staff.id,
      staffCode: staff.staffCode,
      staffName: staff.fullName,
      department: staff.department,
      roleTitle: staff.roleTitle,
      payMonth,
      workingDays,
      presentDays,
      baseSalaryInr,
      allowancesInr,
      deductionsInr,
      netPayableInr,
      paymentMode: payload.paymentMode,
      paymentReference: null,
      status: 'DRAFT',
      notes: payload.notes ? sanitizeHrText(payload.notes, 240) : null,
      approvedBy: null,
      paidAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.hrPayrollRecords.unshift(record);
    this.appendAdminAudit({
      action: 'hr.payroll.created',
      resourceType: 'hr_payroll',
      resourceId: record.id,
      metadata: {
        payrollRef: record.payrollRef,
        staffCode: staff.staffCode,
        payMonth,
        netPayableInr,
      },
    });
    this.persistState();
    return { ...record };
  }

  updateHrPayrollStatus(
    payrollId: string,
    nextStatus: 'APPROVED' | 'PAID',
    paymentReference?: string
  ): HrPayrollRecord {
    const idx = this.hrPayrollRecords.findIndex((p) => p.id === payrollId);
    if (idx === -1) throw new Error('Payroll ledger record not found.');
    const existing = this.hrPayrollRecords[idx]!;
    if (existing.status === 'PAID') {
      throw new Error('Paid payroll records are locked and cannot be altered.');
    }
    const now = new Date().toISOString();
    const cleanRef = paymentReference
      ? sanitizeHrText(paymentReference, 80)
      : existing.paymentReference;

    const updated: HrPayrollRecord = {
      ...existing,
      status: nextStatus,
      approvedBy: existing.approvedBy ?? DEV_PREVIEW_ADMIN_USER.displayName,
      paymentReference:
        nextStatus === 'PAID'
          ? cleanRef || `PAY-${Date.now().toString().slice(-6)}`
          : cleanRef,
      paidAt: nextStatus === 'PAID' ? now : existing.paidAt,
      updatedAt: now,
    };

    this.hrPayrollRecords[idx] = updated;
    this.appendAdminAudit({
      action: `hr.payroll.${nextStatus.toLowerCase()}`,
      resourceType: 'hr_payroll',
      resourceId: updated.id,
      metadata: {
        payrollRef: updated.payrollRef,
        netPayableInr: updated.netPayableInr,
      },
    });
    this.persistState();
    return { ...updated };
  }

  listHrPerformanceNotes(staffId?: string): readonly HrPerformanceNoteRecord[] {
    return this.hrPerformanceNotes
      .filter((n) => (!staffId ? true : n.staffId === staffId))
      .map((n) => ({ ...n }));
  }

  addHrPerformanceNote(payload: {
    readonly staffId: string;
    readonly reviewPeriod: string;
    readonly rating: 1 | 2 | 3 | 4 | 5;
    readonly category: HrPerformanceCategory;
    readonly strengths: string;
    readonly improvementArea: string;
  }): HrPerformanceNoteRecord {
    const staff = this.hrStaffProfiles.find((s) => s.id === payload.staffId);
    if (!staff) throw new Error('Select a valid staff member.');
    const strengths = sanitizeHrText(payload.strengths, 360);
    const improvementArea = sanitizeHrText(payload.improvementArea, 360);
    if (strengths.length < 3) {
      throw new Error('Enter key strengths or evaluation notes.');
    }

    const record: HrPerformanceNoteRecord = {
      id: this.nextId(),
      staffId: staff.id,
      staffCode: staff.staffCode,
      staffName: staff.fullName,
      reviewPeriod: sanitizeHrText(payload.reviewPeriod, 40) || 'Q2 2026',
      rating: payload.rating,
      category: payload.category,
      strengths,
      improvementArea: improvementArea || 'Continue consistent delivery.',
      evaluatorName: DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
      createdAt: new Date().toISOString(),
    };

    this.hrPerformanceNotes.unshift(record);
    this.appendAdminAudit({
      action: 'hr.performance.evaluated',
      resourceType: 'hr_performance',
      resourceId: record.id,
      metadata: {
        staffCode: staff.staffCode,
        rating: record.rating,
        category: record.category,
      },
    });
    this.persistState();
    return { ...record };
  }

  getHrSummaryReport(): {
    readonly totalStaff: number;
    readonly activeStaff: number;
    readonly facultyCount: number;
    readonly presentTodayCount: number;
    readonly onLeaveTodayCount: number;
    readonly pendingLeavesCount: number;
    readonly currentMonthPayrollCommitmentInr: number;
    readonly currentMonthPayrollPaidInr: number;
    readonly verifiedDocumentsCount: number;
    readonly totalDocumentsCount: number;
    readonly averagePerformanceRating: number;
    readonly departmentBreakdown: readonly {
      readonly department: HrDepartment;
      readonly staffCount: number;
      readonly monthlyBaseCommitmentInr: number;
    }[];
    readonly availableBatches: readonly {
      readonly batchCode: string;
      readonly batchName: string;
      readonly courseName: string;
      readonly facultyName: string;
    }[];
  } {
    const today = getTodayIstDateString();
    const currentMonth = getCurrentIstMonthString();
    const activeStaff = this.hrStaffProfiles.filter(
      (s) => s.status === 'ACTIVE' || s.status === 'PROBATION'
    ).length;
    const facultyCount = this.hrStaffProfiles.filter(
      (s) => s.department === 'ACADEMICS_FACULTY'
    ).length;
    const todayAttendance = this.hrAttendanceRecords.filter(
      (a) => a.attendanceDate === today
    );
    const presentTodayCount = todayAttendance.filter(
      (a) =>
        a.status === 'PRESENT' ||
        a.status === 'LATE' ||
        a.status === 'HALF_DAY' ||
        a.status === 'WORK_FROM_HOME'
    ).length;
    const onLeaveTodayCount = todayAttendance.filter(
      (a) => a.status === 'ON_LEAVE'
    ).length;
    const pendingLeavesCount = this.hrLeaveRequests.filter(
      (l) => l.status === 'PENDING'
    ).length;

    const monthPayroll = this.hrPayrollRecords.filter(
      (p) => p.payMonth === currentMonth
    );
    const currentMonthPayrollCommitmentInr = monthPayroll.reduce(
      (acc, p) => acc + p.netPayableInr,
      0
    );
    const currentMonthPayrollPaidInr = monthPayroll
      .filter((p) => p.status === 'PAID')
      .reduce((acc, p) => acc + p.netPayableInr, 0);

    let verifiedDocumentsCount = 0;
    let totalDocumentsCount = 0;
    for (const staff of this.hrStaffProfiles) {
      for (const doc of staff.documents) {
        totalDocumentsCount += 1;
        if (doc.status === 'VERIFIED') verifiedDocumentsCount += 1;
      }
    }

    const averagePerformanceRating =
      this.hrPerformanceNotes.length > 0
        ? Number(
            (
              this.hrPerformanceNotes.reduce((sum, n) => sum + n.rating, 0) /
              this.hrPerformanceNotes.length
            ).toFixed(1)
          )
        : 0;

    const deptMap = new Map<
      HrDepartment,
      { staffCount: number; monthlyBaseCommitmentInr: number }
    >();
    for (const staff of this.hrStaffProfiles) {
      const prev = deptMap.get(staff.department) ?? {
        staffCount: 0,
        monthlyBaseCommitmentInr: 0,
      };
      deptMap.set(staff.department, {
        staffCount: prev.staffCount + 1,
        monthlyBaseCommitmentInr:
          prev.monthlyBaseCommitmentInr +
          (staff.status === 'INACTIVE' ? 0 : staff.monthlyBaseSalaryInr),
      });
    }

    return {
      totalStaff: this.hrStaffProfiles.length,
      activeStaff,
      facultyCount,
      presentTodayCount,
      onLeaveTodayCount,
      pendingLeavesCount,
      currentMonthPayrollCommitmentInr,
      currentMonthPayrollPaidInr,
      verifiedDocumentsCount,
      totalDocumentsCount,
      averagePerformanceRating,
      departmentBreakdown: Array.from(deptMap.entries()).map(
        ([department, stats]) => ({
          department,
          ...stats,
        })
      ),
      availableBatches: this.batches.map((b) => ({
        batchCode: b.batchCode,
        batchName: b.batchName,
        courseName: b.courseTitle ?? 'General Batch',
        facultyName: b.facultyName,
      })),
    };
  }

  // ===========================================================================
  // MARKETING & GROWTH MODULE (CAMPAIGNS, COUPONS, REFERRALS & LIVE ANALYTICS)
  // ===========================================================================

  private ensurePreservedCouponsPresent(): void {
    const seeded = createSeededMarketingCoupons();
    for (const code of PRESERVED_COUPON_CODES) {
      const exists = this.marketingCoupons.some((c) => c.code === code);
      if (!exists) {
        const template = seeded.find((s) => s.code === code);
        if (template) {
          this.marketingCoupons.unshift(template);
        }
      }
    }
  }

  private computeCampaignAttribution(campaign: MarketingCampaignRecord): {
    readonly attributedLeadsCount: number;
    readonly convertedAdmissionsCount: number;
    readonly conversionRatePct: number;
    readonly costPerLeadInr: number | null;
    readonly trackingUrl: string;
  } {
    const campaignToken = campaign.utmCampaign.toLowerCase();
    const matchedLeads = this.leads.filter((lead) => {
      if (lead.source === campaign.channelSource) return true;
      const notes = `${lead.remarks ?? ''} ${lead.nextAction ?? ''}`.toLowerCase();
      return campaignToken.length > 0 && notes.includes(campaignToken);
    });
    const attributedLeadsCount = matchedLeads.length;
    const convertedAdmissionsCount = matchedLeads.filter(
      (l) => l.status === 'CONVERTED'
    ).length;
    const conversionRatePct =
      attributedLeadsCount > 0
        ? Math.round((convertedAdmissionsCount / attributedLeadsCount) * 100)
        : 0;
    const costPerLeadInr =
      attributedLeadsCount > 0 && campaign.spentInr > 0
        ? Math.round(campaign.spentInr / attributedLeadsCount)
        : null;

    return {
      attributedLeadsCount,
      convertedAdmissionsCount,
      conversionRatePct,
      costPerLeadInr,
      trackingUrl: buildUtmTrackingUrl({
        landingPagePath: campaign.landingPagePath,
        utmSource: campaign.utmSource,
        utmMedium: campaign.utmMedium,
        utmCampaign: campaign.utmCampaign,
      }),
    };
  }

  listMarketingCampaigns(filters?: {
    readonly status?: MarketingCampaignStatus | 'ALL';
    readonly search?: string;
  }): readonly (MarketingCampaignRecord & {
    readonly attributedLeadsCount: number;
    readonly convertedAdmissionsCount: number;
    readonly conversionRatePct: number;
    readonly costPerLeadInr: number | null;
    readonly trackingUrl: string;
  })[] {
    const q = (filters?.search ?? '').trim().toLowerCase();
    return this.marketingCampaigns
      .filter((c) => {
        if (filters?.status && filters.status !== 'ALL' && c.status !== filters.status) {
          return false;
        }
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.campaignCode.toLowerCase().includes(q) ||
          c.utmCampaign.toLowerCase().includes(q) ||
          c.utmSource.toLowerCase().includes(q)
        );
      })
      .map((c) => ({
        ...c,
        ...this.computeCampaignAttribution(c),
      }));
  }

  createMarketingCampaign(payload: {
    readonly name: string;
    readonly channelSource: CrmLeadSource;
    readonly utmSource: string;
    readonly utmMedium: string;
    readonly utmCampaign: string;
    readonly landingPagePath: string;
    readonly status?: MarketingCampaignStatus;
    readonly budgetInr: number;
    readonly spentInr?: number;
    readonly startDate: string;
    readonly endDate?: string | null;
    readonly targetAdmissions?: number;
    readonly notes?: string | null;
  }): MarketingCampaignRecord {
    const name = sanitizeMarketingText(payload.name, 140);
    if (name.length < 3) throw new Error('Campaign name must be at least 3 characters.');

    const utmSource = sanitizeUtmToken(payload.utmSource);
    const utmMedium = sanitizeUtmToken(payload.utmMedium);
    const utmCampaign = sanitizeUtmToken(payload.utmCampaign);
    if (!utmSource || !utmMedium || !utmCampaign) {
      throw new Error('Provide utm_source, utm_medium, and utm_campaign parameters.');
    }

    const landingCheck = validateLandingPagePath(payload.landingPagePath);
    if (!landingCheck.valid) {
      throw new Error(landingCheck.error ?? 'Invalid landing page path.');
    }

    this.mktCampaignSeq += 1;
    const now = new Date().toISOString();
    const record: MarketingCampaignRecord = {
      id: this.nextId(),
      campaignCode: `MKT-2026-${String(this.mktCampaignSeq).padStart(2, '0')}`,
      name,
      channelSource: payload.channelSource,
      utmSource,
      utmMedium,
      utmCampaign,
      landingPagePath: landingCheck.normalizedPath,
      status: payload.status ?? 'ACTIVE',
      budgetInr: Math.max(0, Math.round(Number(payload.budgetInr) || 0)),
      spentInr: Math.max(0, Math.round(Number(payload.spentInr) || 0)),
      startDate: payload.startDate || getTodayIstDateString(),
      endDate: payload.endDate?.trim() || null,
      targetAdmissions: Math.max(1, Math.round(Number(payload.targetAdmissions) || 10)),
      notes: payload.notes ? sanitizeMarketingText(payload.notes, 280) : null,
      createdAt: now,
      updatedAt: now,
    };

    this.marketingCampaigns.unshift(record);
    this.appendAdminAudit({
      action: 'marketing.campaign.created',
      resourceType: 'marketing_campaign',
      resourceId: record.id,
      metadata: {
        campaignCode: record.campaignCode,
        utmCampaign: record.utmCampaign,
        channelSource: record.channelSource,
      },
    });
    this.persistState();
    return { ...record };
  }

  updateMarketingCampaign(
    campaignId: string,
    payload: {
      readonly status?: MarketingCampaignStatus;
      readonly budgetInr?: number;
      readonly spentInr?: number;
      readonly targetAdmissions?: number;
      readonly notes?: string | null;
    }
  ): MarketingCampaignRecord {
    const idx = this.marketingCampaigns.findIndex((c) => c.id === campaignId);
    if (idx === -1) throw new Error('Marketing campaign not found.');
    const existing = this.marketingCampaigns[idx]!;
    const updated: MarketingCampaignRecord = {
      ...existing,
      status: payload.status ?? existing.status,
      budgetInr:
        payload.budgetInr !== undefined
          ? Math.max(0, Math.round(Number(payload.budgetInr) || 0))
          : existing.budgetInr,
      spentInr:
        payload.spentInr !== undefined
          ? Math.max(0, Math.round(Number(payload.spentInr) || 0))
          : existing.spentInr,
      targetAdmissions:
        payload.targetAdmissions !== undefined
          ? Math.max(1, Math.round(Number(payload.targetAdmissions) || 1))
          : existing.targetAdmissions,
      notes:
        payload.notes !== undefined
          ? payload.notes
            ? sanitizeMarketingText(payload.notes, 280)
            : null
          : existing.notes,
      updatedAt: new Date().toISOString(),
    };
    this.marketingCampaigns[idx] = updated;
    this.appendAdminAudit({
      action: 'marketing.campaign.updated',
      resourceType: 'marketing_campaign',
      resourceId: updated.id,
      metadata: { campaignCode: updated.campaignCode, status: updated.status },
    });
    this.persistState();
    return { ...updated };
  }

  listMarketingCoupons(filters?: {
    readonly scope?: MarketingEligibilityScope | 'ALL';
    readonly search?: string;
  }): readonly MarketingCouponRecord[] {
    this.ensurePreservedCouponsPresent();
    const q = (filters?.search ?? '').trim().toLowerCase();
    return this.marketingCoupons
      .filter((c) => {
        if (filters?.scope && filters.scope !== 'ALL' && c.eligibilityScope !== filters.scope) {
          return false;
        }
        if (!q) return true;
        return (
          c.code.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      })
      .map((c) => ({ ...c, eligibleCourseSlugs: [...c.eligibleCourseSlugs] }));
  }

  upsertMarketingCoupon(payload: {
    readonly id?: string;
    readonly code: string;
    readonly title: string;
    readonly offerKind: MarketingOfferKind;
    readonly discountType: MarketingDiscountType;
    readonly discountValue: number;
    readonly minOrderInr?: number;
    readonly minQuantity?: number;
    readonly validFrom: string;
    readonly validUntil: string;
    readonly usageLimit?: number | null;
    readonly eligibilityScope: MarketingEligibilityScope;
    readonly eligibleCourseSlugs?: readonly string[];
    readonly description: string;
    readonly isActive?: boolean;
  }): MarketingCouponRecord {
    const code = payload.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 24);
    if (code.length < 3) {
      throw new Error('Coupon / scholarship code must be at least 3 alphanumeric characters.');
    }
    const title = sanitizeMarketingText(payload.title, 120);
    if (title.length < 3) throw new Error('Offer title is required.');

    const discountValue = Math.round(Number(payload.discountValue) || 0);
    if (discountValue <= 0) {
      throw new Error('Discount value must be greater than zero.');
    }
    if (payload.discountType === 'PERCENT' && discountValue > 90) {
      throw new Error('Percentage discount / scholarship cannot exceed 90%.');
    }

    const now = new Date().toISOString();
    const existingIdx = this.marketingCoupons.findIndex(
      (c) => (payload.id && c.id === payload.id) || c.code === code
    );
    const existing = existingIdx >= 0 ? this.marketingCoupons[existingIdx]! : null;
    const isPreserved = (PRESERVED_COUPON_CODES as readonly string[]).includes(code);

    const record: MarketingCouponRecord = {
      id: existing?.id ?? this.nextId(),
      code,
      title,
      offerKind: payload.offerKind,
      discountType: payload.discountType,
      discountValue,
      minOrderInr: Math.max(0, Math.round(Number(payload.minOrderInr) || 0)),
      minQuantity: Math.max(1, Math.round(Number(payload.minQuantity) || 1)),
      validFrom: payload.validFrom || getTodayIstDateString(),
      validUntil: payload.validUntil || '2027-12-31',
      usageLimit:
        payload.usageLimit !== undefined && payload.usageLimit !== null && payload.usageLimit > 0
          ? Math.round(Number(payload.usageLimit))
          : null,
      usedCount: existing?.usedCount ?? 0,
      eligibilityScope: payload.eligibilityScope,
      eligibleCourseSlugs: (payload.eligibleCourseSlugs ?? []).filter(Boolean),
      description: sanitizeMarketingText(payload.description, 260) || title,
      isActive: payload.isActive ?? existing?.isActive ?? true,
      isSystemPreserved: isPreserved || Boolean(existing?.isSystemPreserved),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      this.marketingCoupons[existingIdx] = record;
    } else {
      this.marketingCoupons.unshift(record);
    }

    this.appendAdminAudit({
      action: existing ? 'marketing.coupon.updated' : 'marketing.coupon.created',
      resourceType: 'marketing_coupon',
      resourceId: record.id,
      metadata: {
        code: record.code,
        offerKind: record.offerKind,
        eligibilityScope: record.eligibilityScope,
      },
    });
    this.persistState();
    return { ...record };
  }

  toggleMarketingCouponActive(
    couponId: string,
    isActive: boolean
  ): MarketingCouponRecord {
    const idx = this.marketingCoupons.findIndex((c) => c.id === couponId);
    if (idx === -1) throw new Error('Coupon record not found.');
    const existing = this.marketingCoupons[idx]!;
    const updated: MarketingCouponRecord = {
      ...existing,
      isActive,
      updatedAt: new Date().toISOString(),
    };
    this.marketingCoupons[idx] = updated;
    this.appendAdminAudit({
      action: 'marketing.coupon.toggled',
      resourceType: 'marketing_coupon',
      resourceId: updated.id,
      metadata: { code: updated.code, isActive },
    });
    this.persistState();
    return { ...updated };
  }

  listMarketingCouponRedemptions(
    couponCode?: string
  ): readonly MarketingCouponRedemptionRecord[] {
    const normalized = couponCode?.trim().toUpperCase();
    return this.marketingCouponRedemptions
      .filter((r) => (!normalized ? true : r.couponCode === normalized))
      .map((r) => ({ ...r }));
  }

  recordMarketingCouponRedemption(payload: {
    readonly couponCode: string;
    readonly orderOrAdmissionRef: string;
    readonly customerName: string;
    readonly scope: 'EBOOKS' | 'COURSES';
    readonly orderSubtotalInr: number;
    readonly sourceChannel?: string;
  }): MarketingCouponRedemptionRecord {
    const code = payload.couponCode.trim().toUpperCase();
    const couponIdx = this.marketingCoupons.findIndex((c) => c.code === code);
    if (couponIdx === -1) throw new Error(`Coupon code "${code}" was not found.`);
    const coupon = this.marketingCoupons[couponIdx]!;
    if (!coupon.isActive) throw new Error(`Coupon "${code}" is currently inactive.`);
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new Error(`Coupon "${code}" has reached its usage limit.`);
    }

    const subtotal = Math.max(0, Math.round(Number(payload.orderSubtotalInr) || 0));
    if (subtotal < coupon.minOrderInr) {
      throw new Error(
        `Coupon "${code}" requires a minimum order of ₹${coupon.minOrderInr.toLocaleString('en-IN')}.`
      );
    }

    const discountInr =
      coupon.discountType === 'PERCENT'
        ? Math.min(subtotal, Math.round((subtotal * coupon.discountValue) / 100))
        : Math.min(subtotal, coupon.discountValue);

    const now = new Date().toISOString();
    const redemption: MarketingCouponRedemptionRecord = {
      id: this.nextId(),
      couponId: coupon.id,
      couponCode: coupon.code,
      orderOrAdmissionRef:
        sanitizeMarketingText(payload.orderOrAdmissionRef, 60) ||
        `REF-${Date.now().toString().slice(-6)}`,
      customerName: sanitizeMarketingText(payload.customerName, 120) || 'Student',
      scope: payload.scope,
      orderSubtotalInr: subtotal,
      discountInr,
      redeemedAt: now,
      sourceChannel: sanitizeMarketingText(payload.sourceChannel ?? 'Admin Desk', 80),
    };

    this.marketingCoupons[couponIdx] = {
      ...coupon,
      usedCount: coupon.usedCount + 1,
      updatedAt: now,
    };
    this.marketingCouponRedemptions.unshift(redemption);
    this.appendAdminAudit({
      action: 'marketing.coupon.redeemed',
      resourceType: 'marketing_coupon',
      resourceId: coupon.id,
      metadata: {
        code: coupon.code,
        discountInr,
        scope: payload.scope,
      },
    });
    this.persistState();
    return { ...redemption };
  }

  listMarketingReferrals(search?: string): readonly MarketingReferralRecord[] {
    const q = (search ?? '').trim().toLowerCase();
    return this.marketingReferrals
      .filter((r) => {
        if (!q) return true;
        return (
          r.referralCode.toLowerCase().includes(q) ||
          r.referrerName.toLowerCase().includes(q) ||
          r.referrerType.toLowerCase().includes(q)
        );
      })
      .map((r) => ({ ...r }));
  }

  createMarketingReferral(payload: {
    readonly referralCode?: string;
    readonly referrerName: string;
    readonly referrerType: MarketingReferrerType;
    readonly contactPhone: string;
    readonly commissionPerConversionInr: number;
    readonly commissionRuleLabel?: string;
    readonly status?: MarketingReferralStatus;
  }): MarketingReferralRecord {
    const referrerName = sanitizeMarketingText(payload.referrerName, 120);
    if (referrerName.length < 2) throw new Error('Referrer name is required.');
    const contactPhone = sanitizeMarketingText(payload.contactPhone, 24);
    if (contactPhone.replace(/\D/g, '').length < 10) {
      throw new Error('Enter a valid 10-digit referrer phone number.');
    }

    this.mktReferralSeq += 1;
    const customCode = (payload.referralCode ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 20);
    const referralCode =
      customCode.length >= 4 ? customCode : `REF-EMP-${this.mktReferralSeq}`;

    if (this.marketingReferrals.some((r) => r.referralCode === referralCode)) {
      throw new Error(`Referral code "${referralCode}" already exists.`);
    }

    const commissionPerConversionInr = Math.max(
      0,
      Math.round(Number(payload.commissionPerConversionInr) || 0)
    );
    const now = new Date().toISOString();
    const record: MarketingReferralRecord = {
      id: this.nextId(),
      referralCode,
      referrerName,
      referrerType: payload.referrerType,
      contactPhone,
      commissionRuleLabel:
        sanitizeMarketingText(payload.commissionRuleLabel ?? '', 140) ||
        `₹${commissionPerConversionInr.toLocaleString('en-IN')} per confirmed admission (approval-based)`,
      commissionPerConversionInr,
      referredLeadsCount: 0,
      convertedAdmissionsCount: 0,
      totalEarnedInr: 0,
      totalPaidInr: 0,
      status: payload.status ?? 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    };

    this.marketingReferrals.unshift(record);
    this.appendAdminAudit({
      action: 'marketing.referral.created',
      resourceType: 'marketing_referral',
      resourceId: record.id,
      metadata: {
        referralCode: record.referralCode,
        referrerType: record.referrerType,
      },
    });
    this.persistState();
    return { ...record };
  }

  recordReferralActivity(
    referralId: string,
    payload: {
      readonly addedLeads?: number;
      readonly addedConversions?: number;
    }
  ): MarketingReferralRecord {
    const idx = this.marketingReferrals.findIndex((r) => r.id === referralId);
    if (idx === -1) throw new Error('Referral profile not found.');
    const existing = this.marketingReferrals[idx]!;
    const addedLeads = Math.max(0, Math.round(Number(payload.addedLeads) || 0));
    const addedConversions = Math.max(
      0,
      Math.round(Number(payload.addedConversions) || 0)
    );

    const nextConverted = existing.convertedAdmissionsCount + addedConversions;
    const nextLeads = Math.max(
      nextConverted,
      existing.referredLeadsCount + addedLeads + addedConversions
    );
    const nextEarned =
      existing.totalEarnedInr +
      addedConversions * existing.commissionPerConversionInr;

    const updated: MarketingReferralRecord = {
      ...existing,
      referredLeadsCount: nextLeads,
      convertedAdmissionsCount: nextConverted,
      totalEarnedInr: nextEarned,
      updatedAt: new Date().toISOString(),
    };

    this.marketingReferrals[idx] = updated;
    this.appendAdminAudit({
      action: 'marketing.referral.activity_logged',
      resourceType: 'marketing_referral',
      resourceId: updated.id,
      metadata: {
        referralCode: updated.referralCode,
        addedLeads,
        addedConversions,
      },
    });
    this.persistState();
    return { ...updated };
  }

  listMarketingReferralPayouts(
    status?: MarketingReferralPayoutStatus | 'ALL'
  ): readonly MarketingReferralPayoutRecord[] {
    return this.marketingReferralPayouts
      .filter((p) => (!status || status === 'ALL' ? true : p.status === status))
      .map((p) => ({ ...p }));
  }

  createReferralPayoutRequest(payload: {
    readonly referralId: string;
    readonly amountInr: number;
    readonly conversionsCovered?: number;
    readonly paymentMode: MarketingPayoutPaymentMode;
    readonly notes?: string;
  }): MarketingReferralPayoutRecord {
    const referral = this.marketingReferrals.find((r) => r.id === payload.referralId);
    if (!referral) throw new Error('Select a valid referral partner/code.');
    const amountInr = Math.max(0, Math.round(Number(payload.amountInr) || 0));
    if (amountInr <= 0) throw new Error('Payout amount must be greater than ₹0.');

    const pendingReserved = this.marketingReferralPayouts
      .filter(
        (p) =>
          p.referralId === referral.id &&
          (p.status === 'PENDING_APPROVAL' || p.status === 'APPROVED')
      )
      .reduce((sum, p) => sum + p.amountInr, 0);
    const availableInr = Math.max(
      0,
      referral.totalEarnedInr - referral.totalPaidInr - pendingReserved
    );
    if (amountInr > availableInr) {
      throw new Error(
        `Requested amount (₹${amountInr.toLocaleString('en-IN')}) exceeds verified unpaid referral balance (₹${availableInr.toLocaleString('en-IN')}).`
      );
    }

    this.mktPayoutSeq += 1;
    const record: MarketingReferralPayoutRecord = {
      id: this.nextId(),
      payoutRef: `REF-PAY-${String(this.mktPayoutSeq).padStart(3, '0')}`,
      referralId: referral.id,
      referralCode: referral.referralCode,
      referrerName: referral.referrerName,
      amountInr,
      conversionsCovered: Math.max(
        1,
        Math.round(Number(payload.conversionsCovered) || 1)
      ),
      status: 'PENDING_APPROVAL',
      paymentMode: payload.paymentMode,
      paymentReference: null,
      notes: payload.notes ? sanitizeMarketingText(payload.notes, 220) : null,
      requestedAt: new Date().toISOString(),
      reviewedBy: null,
      reviewedAt: null,
      paidAt: null,
    };

    this.marketingReferralPayouts.unshift(record);
    this.appendAdminAudit({
      action: 'marketing.referral_payout.requested',
      resourceType: 'marketing_referral_payout',
      resourceId: record.id,
      metadata: {
        payoutRef: record.payoutRef,
        referralCode: referral.referralCode,
        amountInr,
      },
    });
    this.persistState();
    return { ...record };
  }

  reviewReferralPayout(
    payoutId: string,
    decision: 'APPROVED' | 'PAID' | 'REJECTED',
    paymentReference?: string,
    notes?: string
  ): MarketingReferralPayoutRecord {
    const idx = this.marketingReferralPayouts.findIndex((p) => p.id === payoutId);
    if (idx === -1) throw new Error('Referral payout record not found.');
    const existing = this.marketingReferralPayouts[idx]!;
    if (existing.status === 'PAID' || existing.status === 'REJECTED') {
      throw new Error('Finalized referral payout records cannot be re-processed.');
    }

    const now = new Date().toISOString();
    const updated: MarketingReferralPayoutRecord = {
      ...existing,
      status: decision,
      reviewedBy: existing.reviewedBy ?? DEV_PREVIEW_ADMIN_USER.displayName,
      reviewedAt: existing.reviewedAt ?? now,
      paymentReference:
        decision === 'PAID'
          ? sanitizeMarketingText(paymentReference ?? '', 80) ||
            `REFPAY-${Date.now().toString().slice(-6)}`
          : existing.paymentReference,
      notes:
        notes && notes.trim()
          ? sanitizeMarketingText(notes, 220)
          : existing.notes,
      paidAt: decision === 'PAID' ? now : existing.paidAt,
    };

    this.marketingReferralPayouts[idx] = updated;

    if (decision === 'PAID') {
      const refIdx = this.marketingReferrals.findIndex(
        (r) => r.id === updated.referralId
      );
      if (refIdx >= 0) {
        const ref = this.marketingReferrals[refIdx]!;
        this.marketingReferrals[refIdx] = {
          ...ref,
          totalPaidInr: ref.totalPaidInr + updated.amountInr,
          updatedAt: now,
        };
      }
    }

    this.appendAdminAudit({
      action: `marketing.referral_payout.${decision.toLowerCase()}`,
      resourceType: 'marketing_referral_payout',
      resourceId: updated.id,
      metadata: {
        payoutRef: updated.payoutRef,
        amountInr: updated.amountInr,
      },
    });
    this.persistState();
    return { ...updated };
  }

  getMarketingAnalyticsSummary(): {
    readonly totalLeads: number;
    readonly convertedLeads: number;
    readonly overallConversionRatePct: number;
    readonly activeCampaignsCount: number;
    readonly totalCampaignBudgetInr: number;
    readonly totalCampaignSpentInr: number;
    readonly totalReferralPayoutsPaidInr: number;
    readonly totalMarketingCostInr: number;
    readonly onlineEbookOrdersCount: number;
    readonly onlineEbookRevenueInr: number;
    readonly onlineFeeReceiptsCount: number;
    readonly onlineFeeRevenueInr: number;
    readonly totalTrackedFeeRevenueInr: number;
    readonly totalCombinedRevenueInr: number;
    readonly totalCouponDiscountsGrantedInr: number;
    readonly leadSourcePerformance: readonly {
      readonly source: CrmLeadSource;
      readonly leadsCount: number;
      readonly convertedCount: number;
      readonly conversionRatePct: number;
    }[];
  } {
    const totalLeads = this.leads.length;
    const convertedLeads = this.leads.filter((l) => l.status === 'CONVERTED').length;
    const overallConversionRatePct =
      totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 100) : 0;

    const sourceMap = new Map<
      CrmLeadSource,
      { leadsCount: number; convertedCount: number }
    >();
    for (const lead of this.leads) {
      const prev = sourceMap.get(lead.source) ?? {
        leadsCount: 0,
        convertedCount: 0,
      };
      sourceMap.set(lead.source, {
        leadsCount: prev.leadsCount + 1,
        convertedCount: prev.convertedCount + (lead.status === 'CONVERTED' ? 1 : 0),
      });
    }

    const leadSourcePerformance = Array.from(sourceMap.entries())
      .map(([source, counts]) => ({
        source,
        leadsCount: counts.leadsCount,
        convertedCount: counts.convertedCount,
        conversionRatePct:
          counts.leadsCount > 0
            ? Math.round((counts.convertedCount / counts.leadsCount) * 100)
            : 0,
      }))
      .sort((a, b) => b.leadsCount - a.leadsCount);

    const activeCampaignsCount = this.marketingCampaigns.filter(
      (c) => c.status === 'ACTIVE'
    ).length;
    const totalCampaignBudgetInr = this.marketingCampaigns.reduce(
      (sum, c) => sum + c.budgetInr,
      0
    );
    const totalCampaignSpentInr = this.marketingCampaigns.reduce(
      (sum, c) => sum + c.spentInr,
      0
    );
    const totalReferralPayoutsPaidInr = this.marketingReferralPayouts
      .filter((p) => p.status === 'PAID')
      .reduce((sum, p) => sum + p.amountInr, 0);
    const totalMarketingCostInr =
      totalCampaignSpentInr + totalReferralPayoutsPaidInr;

    const paidEbookOrders = this.ebookOrders.filter(
      (o) => o.status === 'PAID_UNLOCKED'
    );
    const onlineEbookOrdersCount = paidEbookOrders.length;
    const onlineEbookRevenueInr = paidEbookOrders.reduce(
      (sum, o) => sum + o.netPayableInr,
      0
    );

    const activeReceipts = this.receipts.filter((r) => !r.isVoided);
    const onlineReceipts = activeReceipts.filter(
      (r) =>
        r.paymentMode === 'UPI' ||
        r.paymentMode === 'RAZORPAY' ||
        r.paymentMode === 'BANK_TRANSFER' ||
        r.paymentMode === 'CARD'
    );
    const onlineFeeReceiptsCount = onlineReceipts.length;
    const onlineFeeRevenueInr = onlineReceipts.reduce(
      (sum, r) => sum + r.amountInr,
      0
    );
    const totalTrackedFeeRevenueInr = activeReceipts.reduce(
      (sum, r) => sum + r.amountInr,
      0
    );
    const totalCombinedRevenueInr =
      totalTrackedFeeRevenueInr + onlineEbookRevenueInr;
    const totalCouponDiscountsGrantedInr =
      this.marketingCouponRedemptions.reduce((sum, r) => sum + r.discountInr, 0);

    return {
      totalLeads,
      convertedLeads,
      overallConversionRatePct,
      activeCampaignsCount,
      totalCampaignBudgetInr,
      totalCampaignSpentInr,
      totalReferralPayoutsPaidInr,
      totalMarketingCostInr,
      onlineEbookOrdersCount,
      onlineEbookRevenueInr,
      onlineFeeReceiptsCount,
      onlineFeeRevenueInr,
      totalTrackedFeeRevenueInr,
      totalCombinedRevenueInr,
      totalCouponDiscountsGrantedInr,
      leadSourcePerformance,
    };
  }

  // =========================================================================
  // AI CAREER GUIDANCE & STUDENT LEARNING ASSISTANCE — CONTROLS & GUARDRAILS
  // =========================================================================

  private normalizeAiDailyCounter(): void {
    const todayIst = getTodayIstDateString();
    if (this.aiUsage.lastUsageDateIst !== todayIst) {
      this.aiUsage = {
        ...this.aiUsage,
        studentDailyPromptsUsed: 0,
        adminDailyDraftsUsed: 0,
        lastUsageDateIst: todayIst,
      };
    }
  }

  private ensureSeededAiContentDrafts(): void {
    if (this.aiContentDrafts.length > 0) return;
    const nowIso = new Date().toISOString();
    const tally = listPublicCourses().find((c) => c.slug === 'tallyprime-ultimate') ?? null;
    const seoGen = generateGroundedAiContentDraft({
      category: 'SEO',
      topic: 'TallyPrime with GST & AI Accounting Training',
      course: tally,
      tone: 'Institutional',
    });
    const blogGen = generateGroundedAiContentDraft({
      category: 'BLOG',
      topic: 'Practical GST & Excel Readiness for Commerce Graduates',
      course: tally,
      tone: 'Student-Friendly',
    });
    this.aiContentDrafts = [
      {
        id: 'ai-draft-0001',
        draftCode: 'AID-2026-0001',
        category: 'SEO',
        title: seoGen.title,
        targetCourseSlug: tally?.slug ?? null,
        targetCourseTitle: tally?.name ?? null,
        tone: 'Institutional',
        promptSummary: 'SEO metadata snippet for TallyPrime Ultimate landing page',
        generatedBody: seoGen.generatedBody,
        seoMetaTitle: seoGen.seoMetaTitle,
        seoMetaDescription: seoGen.seoMetaDescription,
        status: 'PENDING_REVIEW',
        requiresHumanApproval: true,
        humanApproved: false,
        reviewedBy: null,
        reviewedAt: null,
        reviewNotes: null,
        publishedAt: null,
        publishedBy: null,
        estimatedTokens: seoGen.estimatedTokens,
        createdBy: 'Content Manager',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'ai-draft-0002',
        draftCode: 'AID-2026-0002',
        category: 'BLOG',
        title: blogGen.title,
        targetCourseSlug: tally?.slug ?? null,
        targetCourseTitle: tally?.name ?? null,
        tone: 'Student-Friendly',
        promptSummary: 'Editorial career guide on GST & Excel workplace readiness',
        generatedBody: blogGen.generatedBody,
        seoMetaTitle: blogGen.seoMetaTitle,
        seoMetaDescription: blogGen.seoMetaDescription,
        status: 'APPROVED',
        requiresHumanApproval: true,
        humanApproved: true,
        reviewedBy: 'A.K. Srivastava (Founder / Owner)',
        reviewedAt: nowIso,
        reviewNotes: 'Verified fees, ISO/IAF/MCA/MSME credentials, and zero job-guarantee claims.',
        publishedAt: null,
        publishedBy: null,
        estimatedTokens: blogGen.estimatedTokens,
        createdBy: 'Content Manager',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];
  }

  private recordAiUsageEvent(input: {
    readonly feature: AiUsageFeatureKey;
    readonly actionLabel: string;
    readonly actorLabel: string;
    readonly estimatedTokens: number;
  }): void {
    const tokens = Math.max(16, Math.round(input.estimatedTokens));
    const entry: AiUsageLogEntry = {
      id: `ai-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      feature: input.feature,
      actionLabel: input.actionLabel,
      actorLabel: input.actorLabel,
      estimatedTokens: tokens,
      externalCostInr: 0,
      providerId: 'empower-local-grounded-v1',
      occurredAt: new Date().toISOString(),
    };
    this.aiUsage = {
      ...this.aiUsage,
      totalEstimatedTokens: this.aiUsage.totalEstimatedTokens + tokens,
      tokensByFeature: {
        ...this.aiUsage.tokensByFeature,
        [input.feature]: (this.aiUsage.tokensByFeature[input.feature] ?? 0) + tokens,
      },
      callsByFeature: {
        ...this.aiUsage.callsByFeature,
        [input.feature]: (this.aiUsage.callsByFeature[input.feature] ?? 0) + 1,
      },
      recentLogs: [entry, ...this.aiUsage.recentLogs].slice(0, 40),
    };
  }

  getAiGuardrailStatus(): AiUsageSnapshot {
    this.normalizeAiDailyCounter();
    return {
      config: {
        ...this.aiGuardrailConfig,
        monthlyBudgetCapInr: 0,
        allowExternalPaidAi: false,
      },
      provider: {
        ...DEFAULT_AI_PROVIDER_CONFIG,
        monthlyTokenQuota: this.aiGuardrailConfig.monthlyTokenQuota,
        monthlyBudgetCapInr: 0,
        externalApiSpendInr: 0,
      },
      publicSessionTurnsUsed: this.aiUsage.publicSessionTurnsUsed,
      studentDailyPromptsUsed: this.aiUsage.studentDailyPromptsUsed,
      adminDailyDraftsUsed: this.aiUsage.adminDailyDraftsUsed,
      lastUsageDateIst: this.aiUsage.lastUsageDateIst,
      careerCounselorSessionsCount: this.aiUsage.careerCounselorSessionsCount,
      studentStudyAssistsCount: this.aiUsage.studentStudyAssistsCount,
      assessmentAssistsCount: this.aiUsage.assessmentAssistsCount,
      contentDraftsGeneratedCount: this.aiUsage.contentDraftsGeneratedCount,
      automationRunsCount: this.aiUsage.automationRunsCount,
      careerLeadsCapturedCount: this.aiUsage.careerLeadsCapturedCount,
      totalEstimatedTokens: this.aiUsage.totalEstimatedTokens,
      estimatedExternalCostInr: 0,
      tokensByFeature: { ...this.aiUsage.tokensByFeature },
      callsByFeature: { ...this.aiUsage.callsByFeature },
      recentLogs: [...this.aiUsage.recentLogs],
    };
  }

  updateAiGuardrailConfig(
    patch: Partial<
      Omit<AiGuardrailConfig, 'allowExternalPaidAi' | 'monthlyBudgetCapInr'>
    >
  ): AiUsageSnapshot {
    this.normalizeAiDailyCounter();
    const nextConfig: AiGuardrailConfig = {
      publicCareerCounselorEnabled:
        typeof patch.publicCareerCounselorEnabled === 'boolean'
          ? patch.publicCareerCounselorEnabled
          : this.aiGuardrailConfig.publicCareerCounselorEnabled,
      studentLearningAssistantEnabled:
        typeof patch.studentLearningAssistantEnabled === 'boolean'
          ? patch.studentLearningAssistantEnabled
          : this.aiGuardrailConfig.studentLearningAssistantEnabled,
      aiAssessmentAssistanceEnabled:
        typeof patch.aiAssessmentAssistanceEnabled === 'boolean'
          ? patch.aiAssessmentAssistanceEnabled
          : this.aiGuardrailConfig.aiAssessmentAssistanceEnabled,
      aiContentAssistanceEnabled:
        typeof patch.aiContentAssistanceEnabled === 'boolean'
          ? patch.aiContentAssistanceEnabled
          : this.aiGuardrailConfig.aiContentAssistanceEnabled,
      aiAutomationEnabled:
        typeof patch.aiAutomationEnabled === 'boolean'
          ? patch.aiAutomationEnabled
          : this.aiGuardrailConfig.aiAutomationEnabled,
      maxPublicSessionTurns:
        patch.maxPublicSessionTurns !== undefined
          ? Math.min(100, Math.max(1, Math.round(Number(patch.maxPublicSessionTurns))))
          : this.aiGuardrailConfig.maxPublicSessionTurns,
      maxStudentDailyPrompts:
        patch.maxStudentDailyPrompts !== undefined
          ? Math.min(100, Math.max(1, Math.round(Number(patch.maxStudentDailyPrompts))))
          : this.aiGuardrailConfig.maxStudentDailyPrompts,
      maxAdminDailyDrafts:
        patch.maxAdminDailyDrafts !== undefined
          ? Math.min(200, Math.max(1, Math.round(Number(patch.maxAdminDailyDrafts))))
          : this.aiGuardrailConfig.maxAdminDailyDrafts,
      maxPromptChars:
        patch.maxPromptChars !== undefined
          ? Math.min(1000, Math.max(120, Math.round(Number(patch.maxPromptChars))))
          : this.aiGuardrailConfig.maxPromptChars,
      monthlyTokenQuota:
        patch.monthlyTokenQuota !== undefined
          ? Math.min(5_000_000, Math.max(10_000, Math.round(Number(patch.monthlyTokenQuota))))
          : this.aiGuardrailConfig.monthlyTokenQuota,
      monthlyBudgetCapInr: 0,
      allowExternalPaidAi: false,
    };
    this.aiGuardrailConfig = nextConfig;
    this.appendAdminAudit({
      action: 'ai.guardrails.updated',
      resourceType: 'ai_guardrails',
      resourceId: 'global',
      metadata: {
        publicCareerCounselorEnabled: nextConfig.publicCareerCounselorEnabled,
        studentLearningAssistantEnabled: nextConfig.studentLearningAssistantEnabled,
        aiAssessmentAssistanceEnabled: nextConfig.aiAssessmentAssistanceEnabled,
        aiContentAssistanceEnabled: nextConfig.aiContentAssistanceEnabled,
        aiAutomationEnabled: nextConfig.aiAutomationEnabled,
        maxPublicSessionTurns: nextConfig.maxPublicSessionTurns,
        maxStudentDailyPrompts: nextConfig.maxStudentDailyPrompts,
        maxAdminDailyDrafts: nextConfig.maxAdminDailyDrafts,
        monthlyTokenQuota: nextConfig.monthlyTokenQuota,
        monthlyBudgetCapInr: 0,
        allowExternalPaidAi: false,
      },
    });
    this.persistState();
    return this.getAiGuardrailStatus();
  }

  consumeAiQuota(
    channel: AiUsageFeatureKey,
    estimatedTokens = 140
  ): {
    readonly allowed: boolean;
    readonly reason?: string;
    readonly remaining: number;
    readonly snapshot: AiUsageSnapshot;
  } {
    this.normalizeAiDailyCounter();

    if (
      this.aiUsage.totalEstimatedTokens + estimatedTokens >
      this.aiGuardrailConfig.monthlyTokenQuota
    ) {
      return {
        allowed: false,
        reason: `Monthly local AI compute token quota (${this.aiGuardrailConfig.monthlyTokenQuota.toLocaleString('en-IN')} tokens) reached. Adjust quota in Master Admin > AI Governance.`,
        remaining: 0,
        snapshot: this.getAiGuardrailStatus(),
      };
    }

    if (channel === 'PUBLIC_CAREER') {
      if (!this.aiGuardrailConfig.publicCareerCounselorEnabled) {
        return {
          allowed: false,
          reason:
            'AI Career Counselor is currently paused by Empower Educare administration. You can still use the 4-Step Career Assessment or contact our Varanasi counseling desk.',
          remaining: 0,
          snapshot: this.getAiGuardrailStatus(),
        };
      }
      if (
        this.aiUsage.publicSessionTurnsUsed >=
        this.aiGuardrailConfig.maxPublicSessionTurns
      ) {
        return {
          allowed: false,
          reason: `You have reached the session guidance limit (${this.aiGuardrailConfig.maxPublicSessionTurns} prompts) to keep this free service fast. Request a free counselor callback or browse our full course catalogue.`,
          remaining: 0,
          snapshot: this.getAiGuardrailStatus(),
        };
      }
      this.aiUsage = {
        ...this.aiUsage,
        publicSessionTurnsUsed: this.aiUsage.publicSessionTurnsUsed + 1,
        careerCounselorSessionsCount:
          this.aiUsage.careerCounselorSessionsCount + 1,
      };
      this.recordAiUsageEvent({
        feature: 'PUBLIC_CAREER',
        actionLabel: 'Public AI Career Counselor turn',
        actorLabel: 'Public Visitor',
        estimatedTokens,
      });
      this.persistState();
      const snap = this.getAiGuardrailStatus();
      return {
        allowed: true,
        remaining: Math.max(
          0,
          snap.config.maxPublicSessionTurns - snap.publicSessionTurnsUsed
        ),
        snapshot: snap,
      };
    }

    if (channel === 'STUDENT_LMS' || channel === 'ASSESSMENT_ASSIST') {
      if (
        channel === 'STUDENT_LMS' &&
        !this.aiGuardrailConfig.studentLearningAssistantEnabled
      ) {
        return {
          allowed: false,
          reason:
            'AI Study Assistant is currently paused by Empower Educare administration. Your official course lessons, DRM study materials, assignments, and exams remain fully available.',
          remaining: 0,
          snapshot: this.getAiGuardrailStatus(),
        };
      }
      if (
        channel === 'ASSESSMENT_ASSIST' &&
        (!this.aiGuardrailConfig.studentLearningAssistantEnabled ||
          !this.aiGuardrailConfig.aiAssessmentAssistanceEnabled)
      ) {
        return {
          allowed: false,
          reason:
            'AI Assessment & Practice Quiz Assistance is currently paused by Empower Educare administration. Your official LMS online exams remain fully available.',
          remaining: 0,
          snapshot: this.getAiGuardrailStatus(),
        };
      }
      if (
        this.aiUsage.studentDailyPromptsUsed >=
        this.aiGuardrailConfig.maxStudentDailyPrompts
      ) {
        return {
          allowed: false,
          reason: `You have used today’s self-study AI limit (${this.aiGuardrailConfig.maxStudentDailyPrompts} assists/day IST). Your official reading notes, audio guides, and faculty support remain unlimited.`,
          remaining: 0,
          snapshot: this.getAiGuardrailStatus(),
        };
      }
      this.aiUsage = {
        ...this.aiUsage,
        studentDailyPromptsUsed: this.aiUsage.studentDailyPromptsUsed + 1,
        studentStudyAssistsCount:
          channel === 'STUDENT_LMS'
            ? this.aiUsage.studentStudyAssistsCount + 1
            : this.aiUsage.studentStudyAssistsCount,
        assessmentAssistsCount:
          channel === 'ASSESSMENT_ASSIST'
            ? this.aiUsage.assessmentAssistsCount + 1
            : this.aiUsage.assessmentAssistsCount,
      };
      this.recordAiUsageEvent({
        feature: channel,
        actionLabel:
          channel === 'ASSESSMENT_ASSIST'
            ? 'Student Practice Quiz & Exam Prep Draft'
            : 'Student LMS Concept / Revision Assist',
        actorLabel: 'Enrolled Student',
        estimatedTokens,
      });
      this.persistState();
      const snap = this.getAiGuardrailStatus();
      return {
        allowed: true,
        remaining: Math.max(
          0,
          snap.config.maxStudentDailyPrompts - snap.studentDailyPromptsUsed
        ),
        snapshot: snap,
      };
    }

    if (channel === 'CONTENT_DRAFT') {
      if (!this.aiGuardrailConfig.aiContentAssistanceEnabled) {
        return {
          allowed: false,
          reason:
            'AI Content Drafting Studio (6.4) is currently disabled in AI Cost & Provider Controls.',
          remaining: 0,
          snapshot: this.getAiGuardrailStatus(),
        };
      }
      if (
        this.aiUsage.adminDailyDraftsUsed >=
        this.aiGuardrailConfig.maxAdminDailyDrafts
      ) {
        return {
          allowed: false,
          reason: `Daily admin AI content draft limit (${this.aiGuardrailConfig.maxAdminDailyDrafts}/day IST) reached.`,
          remaining: 0,
          snapshot: this.getAiGuardrailStatus(),
        };
      }
      this.aiUsage = {
        ...this.aiUsage,
        adminDailyDraftsUsed: this.aiUsage.adminDailyDraftsUsed + 1,
        contentDraftsGeneratedCount:
          this.aiUsage.contentDraftsGeneratedCount + 1,
      };
      this.recordAiUsageEvent({
        feature: 'CONTENT_DRAFT',
        actionLabel: 'Admin AI Content Draft Generated (Pending Human Review)',
        actorLabel: 'Admin Staff',
        estimatedTokens,
      });
      this.persistState();
      const snap = this.getAiGuardrailStatus();
      return {
        allowed: true,
        remaining: Math.max(
          0,
          snap.config.maxAdminDailyDrafts - snap.adminDailyDraftsUsed
        ),
        snapshot: snap,
      };
    }

    // AUTOMATION_ASSIST
    if (!this.aiGuardrailConfig.aiAutomationEnabled) {
      return {
        allowed: false,
        reason:
          'AI Advisory Automation (6.5) is currently disabled in AI Cost & Provider Controls.',
        remaining: 0,
        snapshot: this.getAiGuardrailStatus(),
      };
    }
    this.aiUsage = {
      ...this.aiUsage,
      automationRunsCount: this.aiUsage.automationRunsCount + 1,
    };
    this.recordAiUsageEvent({
      feature: 'AUTOMATION_ASSIST',
      actionLabel: 'Advisory CRM/Support Analysis & Summary',
      actorLabel: 'Admin Staff',
      estimatedTokens,
    });
    this.persistState();
    const snap = this.getAiGuardrailStatus();
    return {
      allowed: true,
      remaining: Math.max(
        0,
        snap.config.maxAdminDailyDrafts - snap.adminDailyDraftsUsed
      ),
      snapshot: snap,
    };
  }

  resetAiSessionQuota(
    channel?: 'PUBLIC_CAREER' | 'STUDENT_LMS' | 'CONTENT_DRAFT'
  ): AiUsageSnapshot {
    this.normalizeAiDailyCounter();
    if (!channel || channel === 'PUBLIC_CAREER') {
      this.aiUsage = { ...this.aiUsage, publicSessionTurnsUsed: 0 };
    }
    if (!channel || channel === 'STUDENT_LMS') {
      this.aiUsage = { ...this.aiUsage, studentDailyPromptsUsed: 0 };
    }
    if (!channel || channel === 'CONTENT_DRAFT') {
      this.aiUsage = { ...this.aiUsage, adminDailyDraftsUsed: 0 };
    }
    this.persistState();
    return this.getAiGuardrailStatus();
  }

  // =========================================================================
  // SECTION 6.4 — AI CONTENT ASSISTANCE (MANDATORY HUMAN APPROVAL GATE)
  // =========================================================================

  listAiContentDrafts(filters?: {
    readonly category?: AiContentDraftCategory | '';
    readonly status?: AiContentApprovalStatus | '';
  }): readonly AiContentDraftRecord[] {
    this.ensureSeededAiContentDrafts();
    return this.aiContentDrafts.filter((draft) => {
      if (filters?.category && draft.category !== filters.category) return false;
      if (filters?.status && draft.status !== filters.status) return false;
      return true;
    });
  }

  generateAiContentDraft(input: {
    readonly category: AiContentDraftCategory;
    readonly topic: string;
    readonly courseSlug?: string | null;
    readonly tone: GenerateAiContentDraftInput['tone'];
    readonly extraInstructions?: string;
    readonly createdByLabel?: string;
  }): {
    readonly ok: boolean;
    readonly error?: string;
    readonly draft?: AiContentDraftRecord;
  } {
    this.ensureSeededAiContentDrafts();
    const cleanTopic = input.topic.replace(/[<>]/g, '').trim();
    if (cleanTopic.length < 3) {
      return {
        ok: false,
        error: 'Please enter a topic or brief (at least 3 characters).',
      };
    }

    const course = input.courseSlug
      ? listPublicCourses().find((c) => c.slug === input.courseSlug) ?? null
      : null;

    const generated = generateGroundedAiContentDraft({
      category: input.category,
      topic: cleanTopic,
      course,
      tone: input.tone,
      extraInstructions: input.extraInstructions,
    });

    const quota = this.consumeAiQuota('CONTENT_DRAFT', generated.estimatedTokens);
    if (!quota.allowed) {
      return { ok: false, error: quota.reason };
    }

    this.aiDraftSeq += 1;
    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    const draftCode = `AID-${year}-${String(this.aiDraftSeq).padStart(4, '0')}`;
    const draft: AiContentDraftRecord = {
      id: `ai-draft-${String(this.aiDraftSeq).padStart(4, '0')}`,
      draftCode,
      category: input.category,
      title: generated.title,
      targetCourseSlug: course?.slug ?? null,
      targetCourseTitle: course?.name ?? null,
      tone: input.tone,
      promptSummary: cleanTopic,
      generatedBody: generated.generatedBody,
      seoMetaTitle: generated.seoMetaTitle,
      seoMetaDescription: generated.seoMetaDescription,
      status: 'PENDING_REVIEW',
      requiresHumanApproval: true,
      humanApproved: false,
      reviewedBy: null,
      reviewedAt: null,
      reviewNotes: null,
      publishedAt: null,
      publishedBy: null,
      estimatedTokens: generated.estimatedTokens,
      createdBy: input.createdByLabel?.trim() || 'Master Admin',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.aiContentDrafts = [draft, ...this.aiContentDrafts];
    this.appendAdminAudit({
      action: 'ai.content.draft_created',
      resourceType: 'ai_content_draft',
      resourceId: draft.id,
      metadata: {
        draftCode: draft.draftCode,
        category: draft.category,
        requiresHumanApproval: true,
        status: draft.status,
      },
    });
    this.persistState();
    return { ok: true, draft };
  }

  updateAiContentDraftBody(
    draftId: string,
    patch: {
      readonly title?: string;
      readonly generatedBody?: string;
      readonly seoMetaTitle?: string;
      readonly seoMetaDescription?: string;
    }
  ): AiContentDraftRecord {
    this.ensureSeededAiContentDrafts();
    const idx = this.aiContentDrafts.findIndex((d) => d.id === draftId);
    if (idx === -1) {
      throw new Error('AI content draft not found.');
    }
    const existing = this.aiContentDrafts[idx]!;
    if (existing.status === 'PUBLISHED') {
      throw new Error('Published content drafts are locked. Generate a new draft version.');
    }
    const nextBody =
      patch.generatedBody !== undefined
        ? patch.generatedBody.replace(/[<>]/g, '')
        : existing.generatedBody;
    const updated: AiContentDraftRecord = {
      ...existing,
      title:
        patch.title !== undefined && patch.title.trim().length > 0
          ? patch.title.replace(/[<>]/g, '').trim()
          : existing.title,
      generatedBody: nextBody,
      seoMetaTitle:
        patch.seoMetaTitle !== undefined
          ? patch.seoMetaTitle.replace(/[<>]/g, '').trim()
          : existing.seoMetaTitle,
      seoMetaDescription:
        patch.seoMetaDescription !== undefined
          ? patch.seoMetaDescription.replace(/[<>]/g, '').trim()
          : existing.seoMetaDescription,
      // Any body edit resets approval to PENDING_REVIEW so a human must re-approve before publishing
      status: 'PENDING_REVIEW',
      humanApproved: false,
      estimatedTokens: estimateLocalTokens(nextBody),
      updatedAt: new Date().toISOString(),
    };
    this.aiContentDrafts = this.aiContentDrafts.map((d) =>
      d.id === draftId ? updated : d
    );
    this.persistState();
    return updated;
  }

  reviewAiContentDraft(
    draftId: string,
    input: {
      readonly decision: 'APPROVED' | 'REVISION_REQUESTED' | 'REJECTED';
      readonly reviewNotes: string;
      readonly reviewerLabel: string;
    }
  ): AiContentDraftRecord {
    this.ensureSeededAiContentDrafts();
    const existing = this.aiContentDrafts.find((d) => d.id === draftId);
    if (!existing) {
      throw new Error('AI content draft not found.');
    }
    const cleanNotes = input.reviewNotes.replace(/[<>]/g, '').trim();
    if (cleanNotes.length < 4) {
      throw new Error('Please enter human review notes (minimum 4 characters).');
    }
    const nowIso = new Date().toISOString();
    const updated: AiContentDraftRecord = {
      ...existing,
      status: input.decision,
      humanApproved: input.decision === 'APPROVED',
      reviewedBy: input.reviewerLabel.trim() || 'Authorized Human Reviewer',
      reviewedAt: nowIso,
      reviewNotes: cleanNotes,
      updatedAt: nowIso,
    };
    this.aiContentDrafts = this.aiContentDrafts.map((d) =>
      d.id === draftId ? updated : d
    );
    this.appendAdminAudit({
      action: 'ai.content.reviewed',
      resourceType: 'ai_content_draft',
      resourceId: updated.id,
      metadata: {
        draftCode: updated.draftCode,
        decision: input.decision,
        reviewedBy: updated.reviewedBy,
      },
    });
    this.persistState();
    return updated;
  }

  publishAiContentDraft(
    draftId: string,
    publisherLabel: string
  ): AiContentDraftRecord {
    this.ensureSeededAiContentDrafts();
    const existing = this.aiContentDrafts.find((d) => d.id === draftId);
    if (!existing) {
      throw new Error('AI content draft not found.');
    }
    if (!existing.humanApproved || existing.status !== 'APPROVED' || !existing.reviewedBy) {
      throw new Error(
        'Mandatory Human Approval Gate: AI-generated drafts cannot be published live until a human reviewer explicitly reviews and approves the draft.'
      );
    }
    const nowIso = new Date().toISOString();
    const published: AiContentDraftRecord = {
      ...existing,
      status: 'PUBLISHED',
      publishedAt: nowIso,
      publishedBy: publisherLabel.trim() || 'Authorized Admin',
      updatedAt: nowIso,
    };
    this.aiContentDrafts = this.aiContentDrafts.map((d) =>
      d.id === draftId ? published : d
    );
    this.appendAdminAudit({
      action: 'ai.content.published',
      resourceType: 'ai_content_draft',
      resourceId: published.id,
      metadata: {
        draftCode: published.draftCode,
        category: published.category,
        reviewedBy: published.reviewedBy,
        publishedBy: published.publishedBy,
      },
    });
    this.persistState();
    return published;
  }

  // =========================================================================
  // SECTION 6.5 — AI ADVISORY AUTOMATION (ZERO AUTONOMOUS SENSITIVE ACTIONS)
  // =========================================================================

  getAiAutomationWorkspace(recordUsage = false): {
    readonly enabled: boolean;
    readonly leadClassificationSuggestions: readonly AiLeadClassificationSuggestion[];
    readonly followUpReminders: readonly AiFollowUpReminderItem[];
    readonly supportCategorizationSuggestions: readonly AiSupportCategorizationSuggestion[];
    readonly enquiryReportSummary: AiEnquiryReportSummary;
    readonly prohibitedActions: typeof PROHIBITED_AUTONOMOUS_ACTIONS;
  } {
    const enabled = this.aiGuardrailConfig.aiAutomationEnabled;
    const dismissed = new Set(this.aiAutomationDismissedIds);
    const enquiryReportSummary = buildEnquiryReportSummary(this.leads);
    if (!enabled) {
      return {
        enabled: false,
        leadClassificationSuggestions: [],
        followUpReminders: [],
        supportCategorizationSuggestions: [],
        enquiryReportSummary,
        prohibitedActions: PROHIBITED_AUTONOMOUS_ACTIONS,
      };
    }

    if (recordUsage) {
      this.consumeAiQuota('AUTOMATION_ASSIST', 180);
    }

    return {
      enabled: true,
      leadClassificationSuggestions: buildLeadClassificationSuggestions(
        this.leads,
        dismissed
      ),
      followUpReminders: buildFollowUpReminders(this.leads),
      supportCategorizationSuggestions: buildSupportCategorizationSuggestions(
        this.studentSupportNotes,
        dismissed
      ),
      enquiryReportSummary,
      prohibitedActions: PROHIBITED_AUTONOMOUS_ACTIONS,
    };
  }

  applyAiLeadClassificationSuggestion(input: {
    readonly leadId: string;
    readonly suggestionId: string;
    readonly temperature: CrmLeadTemperature;
    readonly priority: CrmLeadPriority;
  }): CrmLeadDto {
    const idx = this.leads.findIndex((l) => l.id === input.leadId);
    if (idx === -1) {
      throw new Error('CRM lead not found.');
    }
    const lead = this.leads[idx]!;
    const nowIso = new Date().toISOString();
    const updated: InternalLead = {
      ...lead,
      temperature: input.temperature,
      priority: input.priority,
      remarks: `${lead.remarks ? `${lead.remarks} | ` : ''}[Human Confirmed AI Classification: ${input.temperature}/${input.priority}]`,
      updatedAt: nowIso,
    };
    this.leads = this.leads.map((l) => (l.id === input.leadId ? updated : l));
    if (!this.aiAutomationDismissedIds.includes(input.suggestionId)) {
      this.aiAutomationDismissedIds = [
        ...this.aiAutomationDismissedIds,
        input.suggestionId,
      ];
    }
    this.appendAdminAudit({
      action: 'ai.automation.lead_classification_applied',
      resourceType: 'crm_lead',
      resourceId: updated.id,
      metadata: {
        leadRef: updated.leadRef,
        temperature: input.temperature,
        priority: input.priority,
      },
    });
    this.persistState();
    return this.toLeadDto(updated);
  }

  applyAiSupportCategorySuggestion(input: {
    readonly noteId: string;
    readonly suggestionId: string;
    readonly category: StudentSupportNoteRecord['category'];
    readonly priority: StudentSupportNoteRecord['priority'];
  }): StudentSupportNoteRecord {
    const existing = this.studentSupportNotes.find((n) => n.id === input.noteId);
    if (!existing) {
      throw new Error('Support ticket not found.');
    }
    const updated: StudentSupportNoteRecord = {
      ...existing,
      category: input.category,
      priority: input.priority,
      updatedAt: new Date().toISOString(),
    };
    this.studentSupportNotes = this.studentSupportNotes.map((n) =>
      n.id === input.noteId ? updated : n
    );
    if (!this.aiAutomationDismissedIds.includes(input.suggestionId)) {
      this.aiAutomationDismissedIds = [
        ...this.aiAutomationDismissedIds,
        input.suggestionId,
      ];
    }
    this.appendAdminAudit({
      action: 'ai.automation.support_category_applied',
      resourceType: 'student_support_note',
      resourceId: updated.id,
      metadata: {
        category: input.category,
        priority: input.priority,
      },
    });
    this.persistState();
    return updated;
  }

  dismissAiAutomationSuggestion(suggestionId: string): void {
    if (!this.aiAutomationDismissedIds.includes(suggestionId)) {
      this.aiAutomationDismissedIds = [
        ...this.aiAutomationDismissedIds,
        suggestionId,
      ];
      this.persistState();
    }
  }

  attemptRestrictedAutonomousAction(actionCode: string): {
    readonly allowed: boolean;
    readonly reason: string;
  } {
    const verdict = assertAiAutomationActionAllowed(actionCode);
    if (!verdict.allowed) {
      this.appendAdminAudit({
        action: 'ai.automation.blocked_prohibited_action',
        resourceType: 'ai_guardrails',
        resourceId: actionCode,
        metadata: {
          actionCode,
          reason: verdict.reason,
        },
      });
      this.persistState();
    }
    return verdict;
  }

  captureAiCareerCounselorLead(payload: {
    readonly fullName: string;
    readonly mobile: string;
    readonly email?: string;
    readonly recommendedCourseSlug: string;
    readonly recommendedCourseTitle: string;
    readonly learningMode?: 'Online' | 'Classroom' | 'Hybrid';
    readonly language?: 'en' | 'hinglish';
    readonly conversationSummary?: string;
    readonly consentAccepted: boolean;
    readonly sourceOverride?: 'AI_CAREER_COUNSELOR' | 'CAREER_QUIZ';
  }): {
    readonly ok: boolean;
    readonly error?: string;
    readonly enquiryRef?: string;
    readonly lead?: CrmLeadDto;
  } {
    if (!payload.consentAccepted) {
      return {
        ok: false,
        error:
          'Explicit consent is required before saving your contact details for an academic counselor callback.',
      };
    }
    const cleanName = payload.fullName.replace(/[<>]/g, '').trim();
    const digits = payload.mobile.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (cleanName.length < 2) {
      return { ok: false, error: 'Please enter your full name (at least 2 characters).' };
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      return {
        ok: false,
        error: 'Please enter a valid 10-digit Indian mobile number.',
      };
    }
    if (
      payload.conversationSummary &&
      containsSensitiveGovIdPattern(payload.conversationSummary)
    ) {
      return {
        ok: false,
        error:
          'Please remove any sensitive government ID numbers before submitting your callback request.',
      };
    }

    const langLabel = payload.language === 'hinglish' ? 'Hinglish' : 'English';
    const crmSource = payload.sourceOverride ?? 'AI_CAREER_COUNSELOR';
    const sourceDisplay =
      crmSource === 'CAREER_QUIZ' ? 'Career Quiz (3-Step Finder)' : 'AI Career Counselor';
    const summaryText = payload.conversationSummary
      ? payload.conversationSummary.replace(/[<>]/g, '').trim().slice(0, 320)
      : `${sourceDisplay} recommendation (${langLabel})`;

    const created = this.createCrmLead({
      fullName: cleanName,
      mobile: digits,
      email: payload.email?.trim() || null,
      courseSlug: payload.recommendedCourseSlug || null,
      courseTitle: payload.recommendedCourseTitle || 'General Career Guidance',
      learningMode: payload.learningMode ?? 'Online',
      source: crmSource,
      priority: 'HIGH',
      temperature: 'HOT',
      remarks: `Consent-captured via ${sourceDisplay} (${langLabel}): ${summaryText}`,
    });

    this.aiUsage = {
      ...this.aiUsage,
      careerLeadsCapturedCount: this.aiUsage.careerLeadsCapturedCount + 1,
    };
    this.persistState();

    return {
      ok: true,
      enquiryRef: created.lead.leadRef,
      lead: created.lead,
    };
  }

  // =========================================================================
  // TECHNICAL SEO — INDEXING CONTROLS & REDIRECT MANAGEMENT
  // =========================================================================

  getSeoIndexingConfig(): SeoIndexingConfig {
    return {
      ...this.seoIndexingConfig,
      customNoindexPaths: [...this.seoIndexingConfig.customNoindexPaths],
    };
  }

  updateSeoIndexingConfig(
    patch: Partial<SeoIndexingConfig>
  ): SeoIndexingConfig {
    const nextOrigin =
      patch.canonicalOrigin !== undefined
        ? patch.canonicalOrigin.trim().replace(/\/+$/, '')
        : this.seoIndexingConfig.canonicalOrigin;
    if (nextOrigin && !/^https?:\/\//i.test(nextOrigin)) {
      throw new Error('Canonical origin must start with https:// or http://.');
    }
    const nextPaths =
      patch.customNoindexPaths !== undefined
        ? Array.from(
            new Set(
              patch.customNoindexPaths
                .map((p) => normalizeSeoPath(p))
                .filter((p) => p !== '/')
            )
          )
        : [...this.seoIndexingConfig.customNoindexPaths];

    this.seoIndexingConfig = {
      allowSearchIndexing:
        typeof patch.allowSearchIndexing === 'boolean'
          ? patch.allowSearchIndexing
          : this.seoIndexingConfig.allowSearchIndexing,
      canonicalOrigin: nextOrigin || DEFAULT_SEO_INDEXING_CONFIG.canonicalOrigin,
      defaultOgImage:
        patch.defaultOgImage !== undefined && patch.defaultOgImage.trim()
          ? patch.defaultOgImage.trim()
          : this.seoIndexingConfig.defaultOgImage,
      customNoindexPaths: nextPaths,
      siteName:
        patch.siteName !== undefined && patch.siteName.trim()
          ? patch.siteName.trim()
          : this.seoIndexingConfig.siteName,
    };

    this.appendAdminAudit({
      action: 'seo.indexing_config_updated',
      resourceType: 'seo_config',
      resourceId: 'global',
      metadata: {
        allowSearchIndexing: this.seoIndexingConfig.allowSearchIndexing,
        canonicalOrigin: this.seoIndexingConfig.canonicalOrigin,
        noindexCount: this.seoIndexingConfig.customNoindexPaths.length,
      },
    });
    this.persistState();
    return this.getSeoIndexingConfig();
  }

  listSeoRedirects(): readonly SeoRedirectRule[] {
    return this.seoRedirects.map((r) => ({ ...r }));
  }

  upsertSeoRedirect(payload: {
    readonly id?: string;
    readonly fromPath: string;
    readonly toPath: string;
    readonly statusCode?: 301 | 302;
    readonly enabled?: boolean;
    readonly notes?: string;
  }): SeoRedirectRule {
    const fromPath = normalizeSeoPath(payload.fromPath);
    const toPath = normalizeSeoPath(payload.toPath);
    if (fromPath === '/' || fromPath.length < 2) {
      throw new Error('Source redirect path cannot be the root homepage "/".');
    }
    if (fromPath === toPath) {
      throw new Error('Redirect source and destination paths must be different.');
    }
    if (fromPath.startsWith('/admin') || fromPath.startsWith('/student')) {
      throw new Error('Protected portal paths cannot be redirected.');
    }

    const nowIso = new Date().toISOString();
    const existingIdx = payload.id
      ? this.seoRedirects.findIndex((r) => r.id === payload.id)
      : this.seoRedirects.findIndex(
          (r) => normalizeSeoPath(r.fromPath) === fromPath
        );

    const record: SeoRedirectRule = {
      id:
        existingIdx >= 0
          ? this.seoRedirects[existingIdx]!.id
          : `redir-${this.nextId().slice(-6)}`,
      fromPath,
      toPath,
      statusCode: payload.statusCode === 302 ? 302 : 301,
      enabled: payload.enabled ?? true,
      notes: (payload.notes ?? '').replace(/[<>]/g, '').trim(),
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      this.seoRedirects = this.seoRedirects.map((r, i) =>
        i === existingIdx ? record : r
      );
    } else {
      this.seoRedirects = [record, ...this.seoRedirects];
    }

    this.appendAdminAudit({
      action: 'seo.redirect_saved',
      resourceType: 'seo_redirect',
      resourceId: record.id,
      metadata: {
        fromPath: record.fromPath,
        toPath: record.toPath,
        statusCode: record.statusCode,
        enabled: record.enabled,
      },
    });
    this.persistState();
    return record;
  }

  deleteSeoRedirect(id: string): void {
    const existing = this.seoRedirects.find((r) => r.id === id);
    if (!existing) throw new Error('Redirect rule not found.');
    this.seoRedirects = this.seoRedirects.filter((r) => r.id !== id);
    this.appendAdminAudit({
      action: 'seo.redirect_deleted',
      resourceType: 'seo_redirect',
      resourceId: id,
      metadata: { fromPath: existing.fromPath },
    });
    this.persistState();
  }

  // =========================================================================
  // SECTION 4 — EXECUTIVE OVERVIEW SIGNALS, GOVERNANCE, PAYMENT LINKS,
  // COURSE TRANSFERS, SUPPORT NOTES, FACULTY ATTENDANCE & CONTROLLED EXPORTS
  // =========================================================================

  getExecutiveOverviewSignals(): {
    readonly totalEnquiries: number;
    readonly newLeads: number;
    readonly followUpsPending: number;
    readonly hotLeads: number;
    readonly admissionsInProgress: number;
    readonly totalAdmissions: number;
    readonly activeStudents: number;
    readonly courseWiseEnrolments: readonly {
      readonly courseSlug: string;
      readonly courseTitle: string;
      readonly count: number;
    }[];
    readonly feeCollectionsInr: number;
    readonly outstandingFeesInr: number;
    readonly monthlyRevenueInr: number;
    readonly approvedExpensesInr: number;
    readonly pendingExpensesInr: number;
    readonly netOperatingPerformanceInr: number;
    readonly upcomingBatchesCount: number;
    readonly activeBatchesCount: number;
    readonly attendanceSummary: {
      readonly studentRecordsCount: number;
      readonly studentPresentRatePct: number;
      readonly facultyRecordsToday: number;
      readonly facultyPresentRatePct: number;
    };
    readonly staffActivity: {
      readonly activeStaffCount: number;
      readonly pendingLeaveRequests: number;
      readonly recentAdminActions24h: number;
    };
    readonly onlineCourseAndBookSales: {
      readonly verifiedOnlineCoursePaymentsInr: number;
      readonly ebookOrdersCount: number;
      readonly ebookRevenueInr: number;
      readonly totalOnlineSalesInr: number;
    };
    readonly websitePerformance: {
      readonly publishedCmsBlocks: number;
      readonly totalCmsBlocks: number;
      readonly scheduledCmsBlocks: number;
      readonly activeCampaignsCount: number;
      readonly seoIndexingEnabled: boolean;
      readonly activeRedirectsCount: number;
    };
    readonly partnerPerformance: {
      readonly activePartnersCount: number;
      readonly pendingApplicationsCount: number;
      readonly partnerOrdersCount: number;
      readonly openPartnerTicketsCount: number;
    };
  } {
    const activeLeads = this.leads.filter((l) => l.status !== 'ARCHIVED');
    const newLeads = activeLeads.filter((l) => l.status === 'NEW').length;
    const followUpsPending = activeLeads.filter(
      (l) =>
        l.status === 'FOLLOW_UP_REQUIRED' ||
        l.status === 'COUNSELING_SCHEDULED' ||
        (Boolean(l.nextFollowUpAt) &&
          l.status !== 'CONVERTED' &&
          l.status !== 'LOST' &&
          l.status !== 'NOT_INTERESTED')
    ).length;
    const hotLeads = activeLeads.filter(
      (l) =>
        l.temperature === 'HOT' &&
        l.status !== 'CONVERTED' &&
        l.status !== 'LOST' &&
        l.status !== 'NOT_INTERESTED'
    ).length;
    const admissionsInProgress = activeLeads.filter(
      (l) => l.status === 'ADMISSION_IN_PROGRESS'
    ).length;

    const validAdmissions = this.admissions.filter(
      (a) => a.admissionStatus !== 'CANCELLED'
    );
    const activeStudentIds = new Set(
      validAdmissions
        .filter((a) => a.admissionStatus === 'CONFIRMED' || a.admissionStatus === 'COMPLETED')
        .map((a) => a.studentId)
    );

    const courseCountMap = new Map<string, { courseSlug: string; courseTitle: string; count: number }>();
    for (const adm of validAdmissions) {
      const key = adm.courseSlug || adm.courseTitle;
      const existing = courseCountMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        courseCountMap.set(key, {
          courseSlug: adm.courseSlug,
          courseTitle: adm.courseTitle,
          count: 1,
        });
      }
    }
    const courseWiseEnrolments = Array.from(courseCountMap.values()).sort(
      (a, b) => b.count - a.count
    );

    const now = new Date();
    const currentMonthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const activeReceipts = this.receipts.filter((r) => !r.isVoided);
    const feeCollectionsInr = activeReceipts.reduce((sum, r) => sum + r.amountInr, 0);
    const monthlyFeeReceiptsInr = activeReceipts
      .filter((r) => (r.paymentDate || r.createdAt).startsWith(currentMonthPrefix))
      .reduce((sum, r) => sum + r.amountInr, 0);
    const outstandingFeesInr = this.feePlans.reduce((sum, p) => sum + p.balanceDueInr, 0);

    const approvedExpensesInr = this.expenses
      .filter((e) => e.approvalStatus === 'APPROVED')
      .reduce((sum, e) => sum + e.amountInr, 0);
    const pendingExpensesInr = this.expenses
      .filter((e) => e.approvalStatus === 'PENDING')
      .reduce((sum, e) => sum + e.amountInr, 0);

    const ebookRevenueInr = this.ebookOrders.reduce(
      (sum, o) => sum + (o.netPayableInr ?? 0),
      0
    );
    const verifiedOnlineCoursePaymentsInr = this.paymentSubmissions
      .filter((s) => s.status === 'VERIFIED')
      .reduce((sum, s) => sum + s.amountInr, 0);
    const totalOnlineSalesInr = verifiedOnlineCoursePaymentsInr + ebookRevenueInr;
    const monthlyRevenueInr =
      (monthlyFeeReceiptsInr > 0 ? monthlyFeeReceiptsInr : feeCollectionsInr) +
      ebookRevenueInr;
    const netOperatingPerformanceInr =
      feeCollectionsInr + ebookRevenueInr - approvedExpensesInr;

    const upcomingBatchesCount = this.batches.filter(
      (b) => b.status === 'UPCOMING'
    ).length;
    const activeBatchesCount = this.batches.filter(
      (b) => b.status === 'ACTIVE'
    ).length;

    const studentAtt = Array.from(this.attendanceRecords.values());
    const studentPresentCount = studentAtt.filter(
      (r) => r.status === 'PRESENT' || r.status === 'LATE'
    ).length;
    const studentPresentRatePct =
      studentAtt.length > 0
        ? Math.round((studentPresentCount / studentAtt.length) * 100)
        : 100;

    const todayIst = getTodayIstDateString();
    const facultyToday = this.facultyAttendanceRecords.filter(
      (r) => r.date === todayIst
    );
    const facultyPresentCount = facultyToday.filter(
      (r) => r.status === 'PRESENT' || r.status === 'LATE'
    ).length;
    const facultyPresentRatePct =
      facultyToday.length > 0
        ? Math.round((facultyPresentCount / facultyToday.length) * 100)
        : 100;

    const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
    const recentAdminActions24h = this.adminAuditLogs.filter(
      (l) => Date.parse(l.occurredAt) >= cutoff24h
    ).length;

    const cmsPages = Array.from(this.cmsPagesMap.values());
    const publishedCmsBlocks = cmsPages.filter((p) => p.status === 'published').length;
    const scheduledCmsBlocks = cmsPages.filter((p) => Boolean(p.scheduledPublishAt)).length;

    return {
      totalEnquiries: activeLeads.length,
      newLeads,
      followUpsPending,
      hotLeads,
      admissionsInProgress,
      totalAdmissions: validAdmissions.length,
      activeStudents: activeStudentIds.size || this.studentProfiles.size,
      courseWiseEnrolments,
      feeCollectionsInr,
      outstandingFeesInr,
      monthlyRevenueInr,
      approvedExpensesInr,
      pendingExpensesInr,
      netOperatingPerformanceInr,
      upcomingBatchesCount,
      activeBatchesCount,
      attendanceSummary: {
        studentRecordsCount: studentAtt.length,
        studentPresentRatePct,
        facultyRecordsToday: facultyToday.length,
        facultyPresentRatePct,
      },
      staffActivity: {
        activeStaffCount: this.hrStaffProfiles.filter((s) => s.status === 'ACTIVE').length,
        pendingLeaveRequests: this.hrLeaveRequests.filter((l) => l.status === 'PENDING').length,
        recentAdminActions24h,
      },
      onlineCourseAndBookSales: {
        verifiedOnlineCoursePaymentsInr,
        ebookOrdersCount: this.ebookOrders.length,
        ebookRevenueInr,
        totalOnlineSalesInr,
      },
      websitePerformance: {
        publishedCmsBlocks,
        totalCmsBlocks: cmsPages.length,
        scheduledCmsBlocks,
        activeCampaignsCount: this.marketingCampaigns.filter((c) => c.status === 'ACTIVE').length,
        seoIndexingEnabled: this.seoIndexingConfig.allowSearchIndexing,
        activeRedirectsCount: this.seoRedirects.filter((r) => r.enabled).length,
      },
      partnerPerformance: {
        activePartnersCount: this.partnerAccounts.filter((p) => p.status === 'ACTIVE').length,
        pendingApplicationsCount: this.partnerAccounts.filter(
          (p) => p.status === 'PENDING_APPROVAL'
        ).length,
        partnerOrdersCount: this.partnerOrders.length,
        openPartnerTicketsCount: this.partnerSupportTickets.filter(
          (t) => t.status !== 'RESOLVED'
        ).length,
      },
    };
  }

  getPasswordPolicy(): AdminPasswordPolicyConfig {
    return {
      ...this.passwordPolicy,
      mandatoryMfaRoles: [...this.passwordPolicy.mandatoryMfaRoles],
    };
  }

  updatePasswordPolicy(
    patch: Partial<AdminPasswordPolicyConfig>,
    actorPermissions?: readonly string[]
  ): AdminPasswordPolicyConfig {
    assertRequiredPermission(actorPermissions, 'settings.manage', 'update password policy');
    const nextMin =
      patch.minLength !== undefined
        ? Math.max(8, Math.min(32, Math.round(patch.minLength)))
        : this.passwordPolicy.minLength;
    const nextRotation =
      patch.rotationDays !== undefined
        ? Math.max(30, Math.min(365, Math.round(patch.rotationDays)))
        : this.passwordPolicy.rotationDays;
    const nextFailed =
      patch.maxFailedLoginAttempts !== undefined
        ? Math.max(3, Math.min(10, Math.round(patch.maxFailedLoginAttempts)))
        : this.passwordPolicy.maxFailedLoginAttempts;
    const nextLockout =
      patch.lockoutDurationMinutes !== undefined
        ? Math.max(5, Math.min(120, Math.round(patch.lockoutDurationMinutes)))
        : this.passwordPolicy.lockoutDurationMinutes;
    const nextIdle =
      patch.sessionIdleTimeoutMinutes !== undefined
        ? Math.max(10, Math.min(240, Math.round(patch.sessionIdleTimeoutMinutes)))
        : this.passwordPolicy.sessionIdleTimeoutMinutes;

    const nowIso = new Date().toISOString();
    this.passwordPolicy = {
      minLength: nextMin,
      requireUppercase: patch.requireUppercase ?? this.passwordPolicy.requireUppercase,
      requireLowercase: patch.requireLowercase ?? this.passwordPolicy.requireLowercase,
      requireNumber: patch.requireNumber ?? this.passwordPolicy.requireNumber,
      requireSpecialChar: patch.requireSpecialChar ?? this.passwordPolicy.requireSpecialChar,
      rotationDays: nextRotation,
      maxFailedLoginAttempts: nextFailed,
      lockoutDurationMinutes: nextLockout,
      sessionIdleTimeoutMinutes: nextIdle,
      mandatoryMfaRoles:
        patch.mandatoryMfaRoles !== undefined
          ? Array.from(new Set(patch.mandatoryMfaRoles.map((r) => r.trim().toUpperCase()).filter(Boolean)))
          : [...this.passwordPolicy.mandatoryMfaRoles],
      updatedAt: nowIso,
    };

    this.loginHistory = [
      {
        id: `login-hist-${this.nextId().slice(-6)}`,
        email: DEV_PREVIEW_ADMIN_USER.email,
        displayName:
          DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
        roles: [...DEV_PREVIEW_ADMIN_USER.roles],
        eventType: 'PASSWORD_POLICY_UPDATED' as const,
        outcome: 'success' as const,
        deviceSummary: `Min length ${nextMin}, rotation ${nextRotation}d, lockout ${nextLockout}m`,
        ipLabel: 'Admin Console',
        occurredAt: nowIso,
      },
      ...this.loginHistory,
    ].slice(0, 100);

    this.appendAdminAudit({
      action: 'security.password_policy_updated',
      resourceType: 'security_policy',
      resourceId: 'password_policy',
      metadata: {
        minLength: nextMin,
        rotationDays: nextRotation,
        maxFailedLoginAttempts: nextFailed,
      },
    });
    this.persistState();
    return this.getPasswordPolicy();
  }

  listLoginHistory(limit = 30): readonly AdminLoginHistoryEntry[] {
    return this.loginHistory.slice(0, Math.max(1, limit)).map((e) => ({
      ...e,
      roles: [...e.roles],
    }));
  }

  recordLoginEvent(
    event: Omit<AdminLoginHistoryEntry, 'id' | 'occurredAt'>
  ): AdminLoginHistoryEntry {
    const entry: AdminLoginHistoryEntry = {
      ...event,
      id: `login-hist-${this.nextId().slice(-6)}`,
      roles: [...event.roles],
      occurredAt: new Date().toISOString(),
    };
    this.loginHistory = [entry, ...this.loginHistory].slice(0, 100);
    this.persistState();
    return entry;
  }

  listPaymentLinks(studentId?: string): readonly FeePaymentLinkRecord[] {
    const nowMs = Date.now();
    return this.paymentLinks
      .filter((l) => (!studentId ? true : l.studentId === studentId))
      .map((l) => ({
        ...l,
        status: resolveEffectivePaymentLinkStatus(l, nowMs),
      }));
  }

  createPaymentLink(payload: {
    readonly feePlanId: string;
    readonly amountInr: number;
    readonly installmentLabel: string;
    readonly expiresInHours?: number;
    readonly expiresAtIso?: string;
    readonly discountOrScholarshipNote?: string | null;
    readonly actorPermissions?: readonly string[];
  }): FeePaymentLinkRecord {
    assertRequiredPermission(payload.actorPermissions, 'fees.collect', 'create a fee payment link');
    const plan = this.feePlans.find((p) => p.id === payload.feePlanId);
    if (!plan) throw new Error('Student fee plan not found.');
    const amt = Math.round(payload.amountInr);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw new Error('Payment link amount must be greater than ₹0.');
    }
    if (plan.balanceDueInr > 0 && amt > plan.balanceDueInr) {
      throw new Error(
        `Payment link amount (₹${amt.toLocaleString('en-IN')}) exceeds balance due (₹${plan.balanceDueInr.toLocaleString('en-IN')}).`
      );
    }

    const nowMs = Date.now();
    const expiresAt = payload.expiresAtIso
      ? new Date(payload.expiresAtIso).toISOString()
      : new Date(
          nowMs + Math.max(1, Math.min(720, payload.expiresInHours ?? 48)) * 3600 * 1000
        ).toISOString();

    this.paymentLinkSeq += 1;
    const year = new Date().getUTCFullYear();
    const link: FeePaymentLinkRecord = {
      id: `paylink-${this.paymentLinkSeq}`,
      linkCode: `EE-PAY-${year}-${String(this.paymentLinkSeq).padStart(4, '0')}`,
      studentId: plan.studentId,
      studentCode: plan.studentCode,
      studentName: plan.studentName,
      feePlanId: plan.id,
      courseTitle: plan.courseTitle,
      amountInr: amt,
      installmentLabel:
        payload.installmentLabel.replace(/[<>]/g, '').trim() || 'Online Fee Payment Link',
      discountOrScholarshipNote: payload.discountOrScholarshipNote?.trim() || null,
      status: resolveEffectivePaymentLinkStatus(
        {
          id: '',
          linkCode: '',
          studentId: plan.studentId,
          studentCode: plan.studentCode,
          studentName: plan.studentName,
          feePlanId: plan.id,
          courseTitle: plan.courseTitle,
          amountInr: amt,
          installmentLabel: '',
          discountOrScholarshipNote: null,
          status: 'ACTIVE',
          createdAt: new Date(nowMs).toISOString(),
          expiresAt,
          redeemedAt: null,
          receiptNumber: null,
          createdBy:
            DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
        },
        nowMs
      ),
      createdAt: new Date(nowMs).toISOString(),
      expiresAt,
      redeemedAt: null,
      receiptNumber: null,
      createdBy:
        DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
    };

    this.paymentLinks = [link, ...this.paymentLinks];
    this.appendAdminAudit({
      action: 'finance.payment_link_created',
      resourceType: 'fee_payment_link',
      resourceId: link.id,
      metadata: {
        linkCode: link.linkCode,
        amountInr: link.amountInr,
        expiresAt: link.expiresAt,
      },
    });
    this.persistState();
    return link;
  }

  redeemPaymentLink(
    linkIdOrCode: string,
    options: { readonly nowIso?: string; readonly transactionRef?: string } = {}
  ): {
    readonly link: FeePaymentLinkRecord;
    readonly receipt: FeePaymentReceiptDto;
    readonly feePlan: StudentFeePlanDto;
  } {
    const idx = this.paymentLinks.findIndex(
      (l) => l.id === linkIdOrCode || l.linkCode === linkIdOrCode
    );
    if (idx === -1) throw new Error('Payment link not found.');
    const existing = this.paymentLinks[idx]!;
    const nowMs = options.nowIso ? Date.parse(options.nowIso) : Date.now();
    const effectiveStatus = resolveEffectivePaymentLinkStatus(existing, nowMs);

    if (effectiveStatus === 'EXPIRED') {
      throw new Error(
        `Payment link ${existing.linkCode} expired on ${existing.expiresAt} and can no longer be redeemed.`
      );
    }
    if (effectiveStatus === 'CANCELLED') {
      throw new Error(`Payment link ${existing.linkCode} has been cancelled.`);
    }
    if (effectiveStatus === 'REDEEMED') {
      throw new Error(`Payment link ${existing.linkCode} was already redeemed.`);
    }

    const plan = this.feePlans.find((p) => p.id === existing.feePlanId);
    if (!plan) throw new Error('Associated fee plan no longer exists.');
    const collectible = Math.min(existing.amountInr, plan.balanceDueInr);
    if (collectible <= 0) {
      throw new Error('This fee plan has no remaining balance due.');
    }

    const recorded = this.recordFeePayment({
      feePlanId: plan.id,
      feeComponent: 'COMBINED',
      amountInr: collectible,
      paymentMode: 'UPI',
      transactionRef: options.transactionRef?.trim() || existing.linkCode,
      paymentDate: new Date(nowMs).toISOString().slice(0, 10),
      remarks: `Redeemed payment link ${existing.linkCode} (${existing.installmentLabel})`,
    });

    const updatedLink: FeePaymentLinkRecord = {
      ...existing,
      status: 'REDEEMED',
      redeemedAt: new Date(nowMs).toISOString(),
      receiptNumber: recorded.receipt.receiptNumber,
    };
    this.paymentLinks[idx] = updatedLink;
    this.appendAdminAudit({
      action: 'finance.payment_link_redeemed',
      resourceType: 'fee_payment_link',
      resourceId: updatedLink.id,
      metadata: {
        linkCode: updatedLink.linkCode,
        receiptNumber: recorded.receipt.receiptNumber,
        amountInr: collectible,
      },
    });
    this.persistState();
    return {
      link: updatedLink,
      receipt: recorded.receipt,
      feePlan: recorded.feePlan,
    };
  }

  cancelPaymentLink(linkId: string): FeePaymentLinkRecord {
    const idx = this.paymentLinks.findIndex((l) => l.id === linkId);
    if (idx === -1) throw new Error('Payment link not found.');
    const existing = this.paymentLinks[idx]!;
    if (existing.status === 'REDEEMED') {
      throw new Error('Redeemed payment links cannot be cancelled.');
    }
    const updated: FeePaymentLinkRecord = {
      ...existing,
      status: 'CANCELLED',
    };
    this.paymentLinks[idx] = updated;
    this.appendAdminAudit({
      action: 'finance.payment_link_cancelled',
      resourceType: 'fee_payment_link',
      resourceId: updated.id,
      metadata: { linkCode: updated.linkCode },
    });
    this.persistState();
    return updated;
  }

  listCourseTransfers(studentId?: string): readonly CourseTransferRecord[] {
    return this.courseTransfers.filter((t) =>
      studentId ? t.studentId === studentId : true
    );
  }

  transferOrUpgradeStudentCourse(payload: {
    readonly studentId: string;
    readonly admissionId: string;
    readonly targetCourseSlugOrId: string;
    readonly reason: string;
    readonly actorPermissions?: readonly string[];
  }): {
    readonly transfer: CourseTransferRecord;
    readonly admission: AdmissionDto;
    readonly feePlan: StudentFeePlanDto | null;
  } {
    assertRequiredPermission(
      payload.actorPermissions,
      'admissions.update',
      'transfer or upgrade a student course'
    );
    const trimmedReason = payload.reason.replace(/[<>]/g, '').trim();
    if (trimmedReason.length < 6) {
      throw new Error('Provide a clear transfer/upgrade reason (at least 6 characters).');
    }

    const admIdx = this.admissions.findIndex(
      (a) => a.id === payload.admissionId && a.studentId === payload.studentId
    );
    if (admIdx === -1) throw new Error('Student admission record was not found.');
    const existingAdm = this.admissions[admIdx]!;

    const targetCourse = this.findPublicCourseByIdOrSlug(payload.targetCourseSlugOrId);
    if (!targetCourse) {
      throw new Error('Target course was not found in the Central Course Master.');
    }
    if (this.matchesCourseEnrollment(existingAdm.courseSlug, targetCourse)) {
      throw new Error('Student is already enrolled in the selected target course.');
    }

    const duplicateOther = this.admissions.some(
      (a) =>
        a.id !== existingAdm.id &&
        a.studentId === existingAdm.studentId &&
        a.admissionStatus !== 'CANCELLED' &&
        this.matchesCourseEnrollment(a.courseSlug, targetCourse)
    );
    if (duplicateOther) {
      throw new Error(
        `Duplicate enrollment blocked: ${existingAdm.studentName} already holds an active enrollment in ${targetCourse.name}.`
      );
    }

    const oldCourse = this.findPublicCourseByIdOrSlug(existingAdm.courseSlug);
    const priorOnlineFeeInr = oldCourse?.commercial.onlineCourseFeeInr ?? 0;
    const newOnlineFeeInr =
      targetCourse.commercial.onlineCourseFeeInr ?? priorOnlineFeeInr;
    const feeDeltaInr = newOnlineFeeInr - priorOnlineFeeInr;
    const transferType: 'UPGRADE' | 'TRANSFER' =
      newOnlineFeeInr > priorOnlineFeeInr ? 'UPGRADE' : 'TRANSFER';

    const nowIso = new Date().toISOString();
    const updatedAdm: AdmissionDto = {
      ...existingAdm,
      courseSlug: targetCourse.slug,
      courseTitle: targetCourse.name,
      remarks: `${existingAdm.remarks ? `${existingAdm.remarks} | ` : ''}[${transferType} from ${existingAdm.courseTitle} to ${targetCourse.name}: ${trimmedReason}]`,
      updatedAt: nowIso,
    };
    this.admissions[admIdx] = updatedAdm;

    const planIdx = this.feePlans.findIndex(
      (p) =>
        p.studentId === existingAdm.studentId &&
        (p.enrollmentId === existingAdm.enrollment?.id ||
          p.courseId === existingAdm.courseSlug ||
          p.courseTitle === existingAdm.courseTitle)
    );
    let updatedPlan: StudentFeePlanDto | null = null;
    if (planIdx !== -1) {
      const plan = this.feePlans[planIdx]!;
      const nextOnlineFee = newOnlineFeeInr > 0 ? newOnlineFeeInr : plan.onlineFeeInr;
      const nextClassroomFee = plan.optionalClassroomOpted
        ? plan.optionalClassroomFeeInr
        : 0;
      const nextGrossFee = nextOnlineFee + nextClassroomFee;
      const nextNetFee = Math.max(0, nextGrossFee - plan.discountInr);
      const nextBalance = Math.max(0, nextNetFee - plan.paidAmountInr);
      const nextPlan: StudentFeePlanDto = {
        ...plan,
        courseId: targetCourse.slug,
        courseTitle: targetCourse.name,
        onlineFeeInr: nextOnlineFee,
        grossFeeInr: nextGrossFee,
        netPayableInr: nextNetFee,
        balanceDueInr: nextBalance,
        status:
          nextBalance === 0
            ? 'PAID'
            : plan.paidAmountInr > 0
              ? 'PARTIAL'
              : 'PENDING',
        updatedAt: nowIso,
      };
      this.feePlans[planIdx] = nextPlan;
      updatedPlan = nextPlan;
    }

    const transfer: CourseTransferRecord = {
      id: `crs-trf-${this.nextId().slice(-6)}`,
      studentId: existingAdm.studentId,
      studentCode: existingAdm.studentCode,
      studentName: existingAdm.studentName,
      admissionId: existingAdm.id,
      fromCourseId: oldCourse?.id ?? existingAdm.courseSlug,
      fromCourseTitle: existingAdm.courseTitle,
      toCourseId: targetCourse.id,
      toCourseTitle: targetCourse.name,
      transferType,
      priorOnlineFeeInr,
      newOnlineFeeInr,
      feeDeltaInr,
      classroomSeparationPreserved: true,
      reason: trimmedReason,
      approvedBy:
        DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
      createdAt: nowIso,
    };

    this.courseTransfers = [transfer, ...this.courseTransfers];
    this.appendAdminAudit({
      action: 'student.course_transferred',
      resourceType: 'admission',
      resourceId: existingAdm.id,
      metadata: {
        studentCode: existingAdm.studentCode,
        fromCourse: existingAdm.courseTitle,
        toCourse: targetCourse.name,
        transferType,
        feeDeltaInr,
      },
    });
    this.persistState();

    return {
      transfer,
      admission: updatedAdm,
      feePlan: updatedPlan,
    };
  }

  listStudentSupportNotes(studentId?: string): readonly StudentSupportNoteRecord[] {
    return this.studentSupportNotes.filter((n) =>
      studentId ? n.studentId === studentId : true
    );
  }

  createStudentSupportNote(payload: {
    readonly studentId: string;
    readonly category: StudentSupportCategory;
    readonly subject: string;
    readonly message: string;
    readonly priority?: 'LOW' | 'MEDIUM' | 'HIGH';
    readonly assignedTo?: string;
  }): StudentSupportNoteRecord {
    const adm = this.admissions.find((a) => a.studentId === payload.studentId);
    if (!adm) throw new Error('Student record not found.');
    const subject = payload.subject.replace(/[<>]/g, '').trim();
    const message = payload.message.replace(/[<>]/g, '').trim();
    if (subject.length < 3 || message.length < 4) {
      throw new Error('Provide a subject and note message.');
    }
    if (containsSensitiveGovIdPattern(`${subject} ${message}`)) {
      throw new Error(
        'Do not store sensitive government ID numbers inside support notes.'
      );
    }

    this.supportNoteSeq += 1;
    const nowIso = new Date().toISOString();
    const record: StudentSupportNoteRecord = {
      id: `sup-note-${this.supportNoteSeq}`,
      studentId: adm.studentId,
      studentCode: adm.studentCode,
      studentName: adm.studentName,
      category: payload.category,
      subject,
      message,
      priority: payload.priority ?? 'MEDIUM',
      status: 'OPEN',
      assignedTo:
        payload.assignedTo?.trim() ||
        DEV_PREVIEW_ADMIN_USER.displayName ||
        DEV_PREVIEW_ADMIN_USER.email,
      resolutionNote: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.studentSupportNotes = [record, ...this.studentSupportNotes];
    this.appendAdminAudit({
      action: 'support.student_note_created',
      resourceType: 'student_support_note',
      resourceId: record.id,
      metadata: {
        studentCode: record.studentCode,
        category: record.category,
        priority: record.priority,
      },
    });
    this.persistState();
    return record;
  }

  updateStudentSupportNoteStatus(
    noteId: string,
    status: StudentSupportStatus,
    resolutionNote?: string | null
  ): StudentSupportNoteRecord {
    const idx = this.studentSupportNotes.findIndex((n) => n.id === noteId);
    if (idx === -1) throw new Error('Student support note not found.');
    const existing = this.studentSupportNotes[idx]!;
    const cleanResolution = resolutionNote
      ? resolutionNote.replace(/[<>]/g, '').trim()
      : existing.resolutionNote;
    if (cleanResolution && containsSensitiveGovIdPattern(cleanResolution)) {
      throw new Error('Do not store sensitive government ID numbers in resolution notes.');
    }
    const updated: StudentSupportNoteRecord = {
      ...existing,
      status,
      resolutionNote: cleanResolution || null,
      updatedAt: new Date().toISOString(),
    };
    this.studentSupportNotes[idx] = updated;
    this.appendAdminAudit({
      action: 'support.student_note_updated',
      resourceType: 'student_support_note',
      resourceId: updated.id,
      metadata: { status },
    });
    this.persistState();
    return updated;
  }

  listFacultyAttendance(date?: string): readonly FacultyAttendanceRecord[] {
    const targetDate = date?.trim();
    return this.facultyAttendanceRecords.filter((r) =>
      targetDate ? r.date === targetDate : true
    );
  }

  markFacultyAttendance(payload: {
    readonly date: string;
    readonly staffId: string;
    readonly status: FacultyAttendanceStatus;
    readonly batchCode?: string | null;
    readonly classroomName?: string | null;
    readonly remarks?: string | null;
  }): FacultyAttendanceRecord {
    const staff = this.hrStaffProfiles.find((s) => s.id === payload.staffId);
    if (!staff) throw new Error('Faculty/staff profile not found.');
    const cleanDate = payload.date.trim() || getTodayIstDateString();
    const nowIso = new Date().toISOString();

    const existingIdx = this.facultyAttendanceRecords.findIndex(
      (r) => r.date === cleanDate && r.staffId === staff.id
    );
    const record: FacultyAttendanceRecord = {
      id:
        existingIdx >= 0
          ? this.facultyAttendanceRecords[existingIdx]!.id
          : `fac-att-${this.nextId().slice(-6)}`,
      date: cleanDate,
      staffId: staff.id,
      staffCode: staff.staffCode,
      staffName: staff.fullName,
      department: staff.department,
      batchCode: payload.batchCode?.trim() || null,
      classroomName: payload.classroomName?.trim() || null,
      status: payload.status,
      remarks: payload.remarks ? payload.remarks.replace(/[<>]/g, '').trim() : null,
      markedBy:
        DEV_PREVIEW_ADMIN_USER.displayName ?? DEV_PREVIEW_ADMIN_USER.email,
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      this.facultyAttendanceRecords[existingIdx] = record;
    } else {
      this.facultyAttendanceRecords = [record, ...this.facultyAttendanceRecords];
    }

    this.appendAdminAudit({
      action: 'academics.faculty_attendance_marked',
      resourceType: 'faculty_attendance',
      resourceId: record.id,
      metadata: {
        date: cleanDate,
        staffCode: staff.staffCode,
        status: record.status,
      },
    });
    this.persistState();
    return record;
  }

  getMonthlyExpenseSummary(): {
    readonly totalApprovedInr: number;
    readonly totalPendingInr: number;
    readonly totalRejectedInr: number;
    readonly byCategory: readonly {
      readonly category: string;
      readonly count: number;
      readonly approvedInr: number;
      readonly pendingInr: number;
    }[];
    readonly byVendor: readonly {
      readonly vendorName: string;
      readonly count: number;
      readonly totalInr: number;
    }[];
  } {
    let totalApprovedInr = 0;
    let totalPendingInr = 0;
    let totalRejectedInr = 0;
    const catMap = new Map<
      string,
      { category: string; count: number; approvedInr: number; pendingInr: number }
    >();
    const vendorMap = new Map<
      string,
      { vendorName: string; count: number; totalInr: number }
    >();

    for (const exp of this.expenses) {
      if (exp.approvalStatus === 'APPROVED') totalApprovedInr += exp.amountInr;
      else if (exp.approvalStatus === 'PENDING') totalPendingInr += exp.amountInr;
      else totalRejectedInr += exp.amountInr;

      const c = catMap.get(exp.category) ?? {
        category: exp.category,
        count: 0,
        approvedInr: 0,
        pendingInr: 0,
      };
      c.count += 1;
      if (exp.approvalStatus === 'APPROVED') c.approvedInr += exp.amountInr;
      if (exp.approvalStatus === 'PENDING') c.pendingInr += exp.amountInr;
      catMap.set(exp.category, c);

      const v = vendorMap.get(exp.vendorName) ?? {
        vendorName: exp.vendorName,
        count: 0,
        totalInr: 0,
      };
      v.count += 1;
      if (exp.approvalStatus !== 'REJECTED') v.totalInr += exp.amountInr;
      vendorMap.set(exp.vendorName, v);
    }

    return {
      totalApprovedInr,
      totalPendingInr,
      totalRejectedInr,
      byCategory: Array.from(catMap.values()).sort(
        (a, b) => b.approvedInr + b.pendingInr - (a.approvedInr + a.pendingInr)
      ),
      byVendor: Array.from(vendorMap.values()).sort((a, b) => b.totalInr - a.totalInr),
    };
  }

  attachExpenseVoucher(
    expenseId: string,
    attachmentUrl: string | null
  ): OfficeExpenseDto {
    const res = this.updateOfficeExpense(expenseId, {
      voucherAttachmentUrl: attachmentUrl,
    });
    this.appendAdminAudit({
      action: 'finance.expense_voucher_attached',
      resourceType: 'office_expense',
      resourceId: expenseId,
      metadata: {
        hasVoucher: Boolean(res.expense.voucherAttachmentUrl),
      },
    });
    this.persistState();
    return res.expense;
  }

  recordReportExportAudit(payload: {
    readonly reportKey: string;
    readonly format: 'CSV' | 'JSON';
    readonly rowCount: number;
    readonly actorPermissions?: readonly string[];
  }): void {
    assertRequiredPermission(
      payload.actorPermissions,
      'reports.export',
      `export ${payload.reportKey} report`
    );
    this.appendAdminAudit({
      action: 'reports.exported',
      resourceType: 'report',
      resourceId: payload.reportKey,
      metadata: {
        format: payload.format,
        rowCount: payload.rowCount,
      },
    });
    this.persistState();
  }

  // -------------------- SECTION 5: STUDENT ACCOUNT & SELF-SERVICE --------------------

  setEnrollmentAccessValidity(
    enrollmentId: string,
    accessValidUntil: string | null
  ): void {
    const idx = this.admissions.findIndex(
      (a) => a.enrollment?.id === enrollmentId
    );
    if (idx === -1) throw new Error('Enrollment record not found.');
    const existing = this.admissions[idx]!;
    if (!existing.enrollment) throw new Error('Enrollment record not found.');
    const nowIso = new Date().toISOString();
    this.admissions[idx] = {
      ...existing,
      enrollment: {
        ...existing.enrollment,
        accessValidUntil,
      },
      updatedAt: nowIso,
    };
    this.persistState();
  }

  getStudentAccountSummary(studentId?: string): {
    readonly account: StudentAccountSummaryDto;
  } {
    const baseStudent = studentId
      ? (() => {
          const match = this.admissions.find((a) => a.studentId === studentId);
          return match
            ? {
                studentId: match.studentId,
                studentCode: match.studentCode,
                fullName: match.studentName,
                email: match.studentEmail,
                mobile: match.studentMobile,
              }
            : this.getDefaultPreviewStudent();
        })()
      : this.getDefaultPreviewStudent();

    const profile = this.studentProfiles.get(baseStudent.studentId);
    const meta = this.studentMeta.get(baseStudent.studentId);
    const studentAdmissions = this.admissions.filter(
      (a) => a.studentId === baseStudent.studentId && a.enrollment
    );

    const nowMs = Date.now();
    const enrollments = studentAdmissions.map((adm) => {
      const enr = adm.enrollment!;
      const course = this.findPublicCourseByIdOrSlug(enr.courseSlug);
      const daysRemaining = enr.accessValidUntil
        ? Math.ceil(
            (new Date(enr.accessValidUntil).getTime() - nowMs) / 86_400_000
          )
        : null;
      return {
        enrollmentId: enr.id,
        enrollmentCode: enr.enrollmentCode,
        courseId: course?.id ?? enr.courseSlug,
        courseTitle: course?.name ?? adm.courseTitle,
        learningMode: enr.learningMode,
        batchCode: enr.batchCode,
        digitalAccessStatus: enr.digitalAccessStatus,
        enrolledAt: enr.createdAt,
        accessValidUntil: enr.accessValidUntil,
        daysRemaining,
      };
    });

    const learningHistory: StudentLearningHistoryEntryDto[] = [];

    // 1. Lesson progress events
    for (const prog of this.lmsProgress.values()) {
      if (prog.studentId !== baseStudent.studentId) continue;
      let lessonTitle = 'Course Lesson';
      let courseTitle = 'Enrolled Course';
      for (const mod of this.lmsModules) {
        const hit = mod.lessons.find((l) => l.id === prog.lessonId);
        if (hit) {
          lessonTitle = hit.title;
          courseTitle =
            this.findPublicCourseByIdOrSlug(mod.courseId)?.name ?? courseTitle;
          break;
        }
      }
      learningHistory.push({
        id: `hist-les-${prog.id}`,
        kind: 'LESSON',
        title: lessonTitle,
        courseTitle,
        statusLabel:
          prog.status === 'COMPLETED' ? 'Lesson Completed' : 'In Progress',
        detail: `${Math.round(prog.watchSeconds / 60)} min watch/study recorded`,
        occurredAt: prog.completedAt ?? prog.updatedAt,
      });
    }

    // 2. Assignment submissions
    for (const sub of this.lmsSubmissions) {
      if (sub.studentId !== baseStudent.studentId) continue;
      learningHistory.push({
        id: `hist-asn-${sub.id}`,
        kind: 'ASSIGNMENT',
        title: sub.assignmentTitle,
        courseTitle: sub.courseTitle,
        statusLabel: sub.status.replace(/_/g, ' '),
        detail:
          sub.marksAwarded !== null
            ? `Score: ${sub.marksAwarded}/${sub.maxMarks}`
            : 'Submitted for faculty review',
        occurredAt: sub.gradedAt ?? sub.submittedAt,
      });
    }

    // 3. Online MCQ assessment attempts
    const attempts = devPreviewExamsStore.listStudentAttemptHistory(
      baseStudent.studentId
    );
    for (const att of attempts) {
      learningHistory.push({
        id: `hist-exam-${att.attemptId}`,
        kind: 'ASSESSMENT',
        title: att.assessmentTitle,
        courseTitle: att.courseTitle,
        statusLabel: att.passed ? 'Passed' : 'Attempted',
        detail: `Attempt #${att.attemptNumber} · ${att.scoreObtained}/${att.maxScore} (${att.percentage.toFixed(1)}%)`,
        occurredAt: att.submittedAt,
      });
    }

    // 4. Certificates issued
    const certs = devPreviewExamsStore.listStudentCertificates(
      baseStudent.studentId
    ).certificates;
    for (const cert of certs) {
      learningHistory.push({
        id: `hist-cert-${cert.id}`,
        kind: 'CERTIFICATE',
        title: `${cert.certificateNumber} — ${cert.courseTitle}`,
        courseTitle: cert.courseTitle,
        statusLabel: cert.status === 'VALID' ? 'Certificate Issued' : 'Revoked',
        detail: `Grade ${cert.grade} · ${cert.percentage.toFixed(1)}% (${cert.resultLabel})`,
        occurredAt: cert.issuedAt,
      });
    }

    learningHistory.sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
    );

    const supportTickets = this.listStudentSupportNotes(
      baseStudent.studentId
    ).map((t) => ({
      id: t.id,
      category: t.category,
      subject: t.subject,
      message: t.message,
      priority: t.priority,
      status: t.status,
      assignedTo: t.assignedTo,
      resolutionNote: t.resolutionNote,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));

    const secMeta = this.studentSecurityMeta.get(baseStudent.studentId);
    const pp = this.passwordPolicy;
    const policyParts: string[] = [`Minimum ${pp.minLength} characters`];
    if (pp.requireUppercase) policyParts.push('1 uppercase letter');
    if (pp.requireNumber) policyParts.push('1 number');
    if (pp.requireSpecialChar) policyParts.push('1 special character');

    return {
      account: {
        student: {
          ...baseStudent,
          cityOrArea: meta?.cityOrArea ?? null,
          qualification: meta?.qualification ?? null,
          guardianName: profile?.guardianName ?? null,
          address: profile?.address ?? null,
        },
        enrollments,
        learningHistory,
        supportTickets,
        security: {
          lastPasswordChangedAt: secMeta?.lastPasswordChangedAt ?? null,
          passwordPolicySummary: policyParts.join(' · '),
          minPasswordLength: pp.minLength,
          requireUppercase: pp.requireUppercase,
          requireNumber: pp.requireNumber,
          requireSpecialChar: pp.requireSpecialChar,
        },
      },
    };
  }

  updateStudentAccountProfile(
    payload: {
      readonly email?: string | null;
      readonly cityOrArea?: string | null;
      readonly qualification?: string | null;
      readonly address?: string | null;
    },
    studentId?: string
  ): { readonly account: StudentAccountSummaryDto } {
    const targetId = studentId ?? this.getDefaultPreviewStudent().studentId;
    const cleanEmail = payload.email?.trim() || null;
    const cleanCity = payload.cityOrArea?.replace(/[<>]/g, '').trim() || null;
    const cleanQual =
      payload.qualification?.replace(/[<>]/g, '').trim() || null;
    const cleanAddress = payload.address?.replace(/[<>]/g, '').trim() || null;

    if (
      containsSensitiveGovIdPattern(
        `${cleanEmail ?? ''} ${cleanCity ?? ''} ${cleanQual ?? ''} ${cleanAddress ?? ''}`
      )
    ) {
      throw new Error(
        'Do not enter sensitive government ID numbers in student profile fields.'
      );
    }

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    this.admissions = this.admissions.map((a) =>
      a.studentId === targetId
        ? {
            ...a,
            studentEmail: cleanEmail ?? a.studentEmail,
          }
        : a
    );

    const existingMeta = this.studentMeta.get(targetId) ?? {
      dateOfBirth: null,
      qualification: null,
      cityOrArea: null,
    };
    this.studentMeta.set(targetId, {
      ...existingMeta,
      cityOrArea:
        payload.cityOrArea !== undefined ? cleanCity : existingMeta.cityOrArea,
      qualification:
        payload.qualification !== undefined
          ? cleanQual
          : existingMeta.qualification,
    });

    const existingProf = this.studentProfiles.get(targetId);
    if (existingProf && payload.address !== undefined) {
      this.studentProfiles.set(targetId, {
        ...existingProf,
        address: cleanAddress,
        updatedAt: new Date().toISOString(),
      });
    }

    this.persistState();
    return this.getStudentAccountSummary(targetId);
  }

  submitStudentSupportTicket(
    payload: {
      readonly category: StudentSupportCategory;
      readonly subject: string;
      readonly message: string;
      readonly priority?: 'LOW' | 'MEDIUM' | 'HIGH';
    },
    studentId?: string
  ): { readonly ticket: StudentSupportNoteRecord } {
    const targetId = studentId ?? this.getDefaultPreviewStudent().studentId;
    const record = this.createStudentSupportNote({
      studentId: targetId,
      category: payload.category,
      subject: payload.subject,
      message: payload.message,
      priority: payload.priority ?? 'MEDIUM',
      assignedTo: 'Student Support Desk',
    });
    return { ticket: record };
  }

  changeStudentAccountPassword(
    payload: {
      readonly currentPassword: string;
      readonly newPassword: string;
      readonly confirmPassword: string;
    },
    studentId?: string
  ): { readonly changedAt: string; readonly message: string } {
    const targetId = studentId ?? this.getDefaultPreviewStudent().studentId;
    if (!payload.currentPassword || payload.currentPassword.trim().length < 4) {
      throw new Error('Please enter your current password.');
    }
    if (payload.newPassword !== payload.confirmPassword) {
      throw new Error('New password and confirmation password do not match.');
    }
    if (payload.newPassword === payload.currentPassword) {
      throw new Error('New password must differ from your current password.');
    }

    const pp = this.passwordPolicy;
    if (payload.newPassword.length < pp.minLength) {
      throw new Error(
        `New password must be at least ${pp.minLength} characters long.`
      );
    }
    if (pp.requireUppercase && !/[A-Z]/.test(payload.newPassword)) {
      throw new Error('New password must include at least one uppercase letter.');
    }
    if (pp.requireNumber && !/\d/.test(payload.newPassword)) {
      throw new Error('New password must include at least one number.');
    }
    if (
      pp.requireSpecialChar &&
      !/[^A-Za-z0-9]/.test(payload.newPassword)
    ) {
      throw new Error(
        'New password must include at least one special character (e.g., @, #, $, !).'
      );
    }

    const changedAt = new Date().toISOString();
    this.studentSecurityMeta.set(targetId, {
      lastPasswordChangedAt: changedAt,
    });
    this.appendAdminAudit({
      action: 'student.password_changed',
      resourceType: 'student_account',
      resourceId: targetId,
      metadata: { changedAt },
    });
    this.persistState();

    return {
      changedAt,
      message:
        'Your Student Portal password has been updated cleanly against institutional security policy.',
    };
  }
}

export const devPreviewStore = new DevPreviewStore();

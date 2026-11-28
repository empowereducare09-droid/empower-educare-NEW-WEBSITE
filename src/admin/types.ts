/**
 * EMPOWER EDUCARE MASTER ADMIN DASHBOARD — FRONTEND DTO TYPES (PHASE A1.5)
 *
 * Strictly mirrors the sanitized server-side response shapes from `/api/v1/auth/*`
 * and `/api/v1/admin/*`. Never models raw session tokens, password hashes,
 * encrypted TOTP secrets, or internal database-only fields.
 */

export type AdminSessionState =
  | 'active'
  | 'mfa_required'
  | 'mfa_enrollment_required';

export type AdminUserStatus = 'pending' | 'active' | 'suspended' | 'disabled';

export type SessionLifecycleStatus = 'active' | 'expired' | 'revoked';

export type AuditOutcome = 'success' | 'failure' | 'denied';

export interface AuthenticatedAdminUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly status: AdminUserStatus;
  readonly mfaEnrolled: boolean;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

export interface AuthMeResponse {
  readonly authenticated: boolean;
  readonly sessionState: AdminSessionState;
  readonly mfaRequired: boolean;
  readonly sessionId?: string;
  readonly mfaVerifiedAt?: string | null;
  readonly user: AuthenticatedAdminUser;
}

export interface MfaEnrollResponse {
  readonly otpauthUri: string;
  readonly secretBase32: string;
  readonly issuer: string;
  readonly accountName: string;
}

export interface MfaConfirmResponse {
  readonly authenticated: boolean;
  readonly sessionState: AdminSessionState;
  readonly mfaEnrolled: boolean;
  readonly recoveryCodes: readonly string[];
  readonly user: AuthenticatedAdminUser;
}

export interface MfaVerifyResponse {
  readonly authenticated: boolean;
  readonly sessionState: AdminSessionState;
  readonly method: 'totp' | 'recovery_code';
  readonly remainingRecoveryCodes?: number;
  readonly user: AuthenticatedAdminUser;
}

export interface SafeAdminUserSummary {
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly status: AdminUserStatus;
  readonly mfaEnrolled: boolean;
  readonly mfaEnrolledAt: string | null;
  readonly roles: readonly string[];
  readonly lastLoginAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SafeAuditLogSummary {
  readonly id: string;
  readonly occurredAt: string;
  readonly actorUserId: string | null;
  readonly actorEmail: string | null;
  readonly actorDisplayName: string | null;
  readonly actorRoleSnapshot: readonly string[];
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string | null;
  readonly outcome: AuditOutcome;
  readonly requestId: string | null;
  readonly userAgent: string | null;
  readonly metadata: Readonly<Record<string, string | number | boolean | null>>;
}

export interface SafeAdminUserDetail extends SafeAdminUserSummary {
  readonly firebaseUid: string;
  readonly activeSessionCount: number;
  readonly recentActivity: readonly SafeAuditLogSummary[];
}

export interface SafeAdminPermissionSummary {
  readonly id: string;
  readonly permissionKey: string;
  readonly resource: string;
  readonly action: string;
  readonly description: string;
  readonly isSystemManaged: boolean;
}

export interface SafeAdminRoleSummary {
  readonly id: string;
  readonly roleKey: string;
  readonly name: string;
  readonly description: string;
  readonly isSystemManaged: boolean;
  readonly assignedUserCount: number;
  readonly permissions: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SafeAdminSessionSummary {
  readonly id: string;
  readonly adminUserId: string;
  readonly adminEmail: string;
  readonly adminDisplayName: string | null;
  readonly adminRoles: readonly string[];
  readonly state: AdminSessionState;
  readonly status: SessionLifecycleStatus;
  readonly isCurrentSession: boolean;
  readonly createdAt: string;
  readonly lastActivityAt: string;
  readonly idleExpiresAt: string;
  readonly absoluteExpiresAt: string;
  readonly mfaVerifiedAt: string | null;
  readonly revokedAt: string | null;
  readonly revokedReason: string | null;
  readonly userAgentSummary: string | null;
}

export interface PaginatedResponse<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface AdminOverviewResponse {
  readonly counts: {
    readonly totalAdmins: number | null;
    readonly activeAdmins: number | null;
    readonly pendingAdmins: number | null;
    readonly suspendedAdmins: number | null;
    readonly disabledAdmins: number | null;
    readonly availableRoles: number | null;
    readonly activeSessions: number | null;
  };
  readonly access: {
    readonly canViewAdmins: boolean;
    readonly canManageAdmins: boolean;
    readonly canViewRoles: boolean;
    readonly canManageRoles: boolean;
    readonly canViewAudit: boolean;
  };
  readonly recentSecurityEvents: readonly SafeAuditLogSummary[];
  readonly recentAdminActivities: readonly SafeAuditLogSummary[];
}

export interface AuditFilterMetaResponse {
  readonly actions: readonly string[];
  readonly resourceTypes: readonly string[];
  readonly outcomes: readonly AuditOutcome[];
  readonly immutable: boolean;
}

export interface ListAdminUsersParams {
  page?: number;
  pageSize?: number;
  search?: string;
  role?: string;
  status?: AdminUserStatus | '';
  sortBy?: 'createdAt' | 'lastLoginAt' | 'email' | 'displayName' | 'status';
  sortDir?: 'asc' | 'desc';
}

export interface ListAdminSessionsParams {
  page?: number;
  pageSize?: number;
  userId?: string;
  status?: 'active' | 'expired' | 'revoked' | 'all';
}

export interface ListAuditLogsParams {
  page?: number;
  pageSize?: number;
  action?: string;
  resourceType?: string;
  outcome?: AuditOutcome | '';
  actorUserId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

// -----------------------------------------------------------------------------
// PHASE 2 — CENTRAL COURSE MANAGEMENT & WEBSITE CMS DTO TYPES
// -----------------------------------------------------------------------------

export type CourseStatus =
  | 'draft'
  | 'published'
  | 'unpublished'
  | 'archived'
  | 'discontinued';

export type CourseContentCompleteness =
  | 'owner_verified'
  | 'partial_verified'
  | 'pending_owner_input';

export type CoursePricingType = 'paid' | 'free' | 'enquiry_only';

export type CourseMediaRole =
  | 'thumbnail'
  | 'banner'
  | 'gallery'
  | 'module_resource'
  | 'pdf_reference'
  | 'ebook_reference'
  | 'video_reference'
  | 'assignment_attachment'
  | 'project_resource';

export type MediaAccessClassification =
  | 'public_marketing'
  | 'enrolled_student_readonly'
  | 'restricted_b2b_whitelabel';

export type CmsPageStatus = 'draft' | 'published' | 'scheduled' | 'unpublished';

export interface MediaStorageStatus {
  readonly configured: boolean;
  readonly provider: 'unconfigured' | 's3' | 'r2' | 'gcs';
  readonly bucketName: string | null;
  readonly directUploadAvailable: boolean;
  readonly signedReadUrlAvailable: boolean;
  readonly policyNote: string;
}

export interface CourseOverviewMetrics {
  readonly totalCourses: number;
  readonly publishedCourses: number;
  readonly draftCourses: number;
  readonly unpublishedCourses: number;
  readonly archivedCourses: number;
  readonly discontinuedCourses: number;
  readonly verifiedCourses: number;
  readonly incompleteCourses: number;
  readonly categoriesCount: number;
  readonly mediaAssetsCount: number;
  readonly cmsPagesTotal: number;
  readonly cmsPagesPublished: number;
}

export interface AdminCourseCategorySummary {
  readonly id: string;
  readonly slug: string;
  readonly label: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly isApproved: boolean;
  readonly courseCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CourseTopicGroupDoc {
  readonly topicTitle: string;
  readonly subtopics: readonly string[];
}

export interface CourseModuleDoc {
  readonly moduleNumber: number;
  readonly title: string;
  readonly description: string | null;
  readonly topics: readonly string[];
  readonly topicGroups: readonly CourseTopicGroupDoc[];
  readonly practicalFocus: string | null;
  readonly practicalTraining: readonly string[];
  readonly projectsAndAssignments: readonly string[];
  readonly aiIntegration: readonly string[];
  readonly learningOutcomes: readonly string[];
  readonly durationNote: string | null;
}

export interface CourseClassroomFeeDoc {
  readonly available: boolean | null;
  readonly strictlyOptional: true;
  readonly campusLocation: string | null;
  readonly durationMonths: number | null;
  readonly installmentAmountInr: number | null;
  readonly installmentCount: number | null;
  readonly totalClassroomFeeInr: number | null;
  readonly combinedTotalInr: number | null;
  readonly paymentTermsNote: string | null;
}

export interface CourseCommercialDoc {
  readonly pricingType: CoursePricingType;
  readonly currency: 'INR';
  readonly onlineCourseFeeInr: number | null;
  readonly listFeeInr: number | null;
  readonly promotionalFeeInr: number | null;
  readonly discountLabel: string | null;
  readonly discountValidFrom: string | null;
  readonly discountValidUntil: string | null;
  readonly effectiveFrom: string | null;
  readonly installmentNote: string | null;
  readonly existingStudentProtectionNote: string;
  readonly optionalClassroom: CourseClassroomFeeDoc | null;
  readonly paymentTerms: string | null;
}

export interface CourseStructuredContent {
  readonly courseCode: string;
  readonly eduOsCourseId: string | null;
  readonly internalCode: string | null;
  readonly name: string;
  readonly fullForm: string | null;
  readonly slug: string;
  readonly legacySlugs: readonly string[];
  readonly courseType: string | null;
  readonly categoryId: string | null;
  readonly categoryLabel: string | null;
  readonly level: string | null;
  readonly aiPowered: boolean | null;
  readonly featured: boolean;
  readonly displayOrder: number;
  readonly tagline: string | null;
  readonly shortDescription: string | null;
  readonly fullDescription: string | null;
  readonly hasFreePreview?: boolean;
  readonly hasEbooksPdfs?: boolean;
  readonly hasRecordedVideos?: boolean;
  readonly freePreviewTitle?: string | null;
  readonly freePreviewContent?: string | null;
  readonly bannerImageUrl?: string | null;
  readonly overviewYoutubeUrl?: string | null;
  readonly promoVideoUrl?: string | null;
  readonly youtubePreviewUrl?: string | null;
  readonly studentGuideYoutubeUrl?: string | null;
  readonly studentGuideVideoUrl?: string | null;
  readonly highlights: readonly string[];
  readonly academic: {
    readonly durationMonths: number | null;
    readonly durationLabel: string | null;
    readonly moduleCount: number | null;
    readonly modules: readonly CourseModuleDoc[];
    readonly practicalTraining: readonly string[];
    readonly projects: readonly string[];
    readonly aiIntegrationSummary: readonly string[];
    readonly finalCapstone: string | null;
    readonly learningOutcomes: readonly string[];
  };
  readonly commercial: CourseCommercialDoc;
  readonly digitalAccess: {
    readonly totalAccessMonths: number | null;
    readonly additionalAccessMonths: number | null;
    readonly accessPlatform: string | null;
    readonly androidAppAvailable: boolean | null;
    readonly webAccessAvailable: boolean | null;
    readonly accessSummaryNote: string | null;
  };
  readonly learningPackage: {
    readonly learningMethodology: readonly string[];
    readonly practicalLearningStructure: string | null;
    readonly recordedVideos: boolean | null;
    readonly ebooksReadOnly: boolean | null;
    readonly pptsReadOnly: boolean | null;
    readonly assignments: boolean | null;
    readonly assessments: string | null;
    readonly practicalExercises: string | null;
    readonly finalPracticalExamination: string | null;
    readonly certificationRequirements: readonly string[];
    readonly certificateEligibility: string | null;
    readonly studyMaterialPolicy: {
      readonly eligibleEnrolledStudentsOnly: true;
      readonly entitlementAndValidityRestricted: true;
      readonly separateAuthenticatedStudentSystem: true;
      readonly deliveryMode: 'read_only_viewer';
      readonly publicDownloadAllowed: false;
      readonly exposeGoogleDriveMasterLinks: false;
      readonly whiteLabelIncludedForNormalStudents: false;
      readonly whiteLabelRestrictedToAuthorizedB2BPartners: true;
      readonly studentAccessPolicyNote: string;
      readonly whiteLabelPolicyNote: string;
    };
  };
  readonly policies: {
    readonly digitalAccessValidityPolicy: string | null;
    readonly additionalAccessPolicy: string | null;
    readonly classroomTrainingConditions: string | null;
    readonly supportAndDoubtClearing: string | null;
    readonly assessmentAndCertificationConditions: string | null;
    readonly refundOrCancellationPolicy: string | null;
  };
  readonly career: {
    readonly targetAudience: readonly string[];
    readonly eligibility: string | null;
    readonly potentialCareerRoles: readonly string[];
    readonly careerPreparation: readonly string[];
    readonly placementDisclaimer: string | null;
  };
  readonly faqs: readonly { readonly question: string; readonly answer: string }[];
  readonly media: {
    readonly thumbnailMediaId: string | null;
    readonly bannerMediaId: string | null;
    readonly galleryMediaIds: readonly string[];
    readonly promoVideoUrl: string | null;
    readonly bannerImageUrl?: string | null;
    readonly studentGuideVideoUrl?: string | null;
  };
  readonly seo: {
    readonly title: string | null;
    readonly description: string | null;
    readonly canonicalUrl: string | null;
    readonly ogImageUrl: string | null;
  };
  readonly verification: {
    readonly syllabusSourceStatus: CourseContentCompleteness;
    readonly feeVerificationStatus: CourseContentCompleteness;
    readonly durationVerificationStatus: CourseContentCompleteness;
    readonly contentApprovalStatus: CourseContentCompleteness;
    readonly publicationMode:
      | 'published_full'
      | 'published_catalogue_only'
      | 'draft_hidden';
    readonly sourceReference: string | null;
    readonly lastUpdated: string;
  };
}

export interface AdminCourseListItem {
  readonly id: string;
  readonly courseCode: string;
  readonly slug: string;
  readonly name: string;
  readonly fullForm: string | null;
  readonly categoryId: string | null;
  readonly categoryLabel: string | null;
  readonly level: string | null;
  readonly aiPowered: boolean | null;
  readonly featured: boolean;
  readonly displayOrder: number;
  readonly status: CourseStatus;
  readonly contentCompleteness: CourseContentCompleteness;
  readonly pricingType: CoursePricingType;
  readonly onlineCourseFeeInr: number | null;
  readonly optionalClassroomTotalInr: number | null;
  readonly durationMonths: number | null;
  readonly moduleCount: number | null;
  readonly draftVersionNumber: number;
  readonly publishedVersionNumber: number | null;
  readonly hasUnpublishedDraftChanges: boolean;
  readonly lockVersion: number;
  readonly publishedAt: string | null;
  readonly updatedAt: string;
}

export interface AdminCourseDetail extends AdminCourseListItem {
  readonly eduOsCourseId: string | null;
  readonly legacySlugs: readonly string[];
  readonly slugAliases: readonly string[];
  readonly courseType: string | null;
  readonly draftData: CourseStructuredContent;
  readonly publishedData: CourseStructuredContent | null;
  readonly archivedAt: string | null;
  readonly createdAt: string;
}

export interface AdminPriceHistoryEntry {
  readonly id: string;
  readonly courseId: string;
  readonly pricingType: CoursePricingType;
  readonly currency: string;
  readonly previousOnlineFeeInr: number | null;
  readonly newOnlineFeeInr: number | null;
  readonly previousClassroomFeeInr: number | null;
  readonly newClassroomFeeInr: number | null;
  readonly previousPromotionalFeeInr: number | null;
  readonly newPromotionalFeeInr: number | null;
  readonly previousListFeeInr: number | null;
  readonly newListFeeInr: number | null;
  readonly discountLabel: string | null;
  readonly discountValidFrom: string | null;
  readonly discountValidUntil: string | null;
  readonly effectiveAt: string;
  readonly reason: string;
  readonly isPublishedSnapshot: boolean;
  readonly changedByUserId: string | null;
  readonly changedByEmail: string | null;
  readonly createdAt: string;
}

export interface AdminCourseVersionSummary {
  readonly id: string;
  readonly courseId: string;
  readonly versionNumber: number;
  readonly status: CourseStatus;
  readonly changeSummary: string;
  readonly createdByUserId: string | null;
  readonly createdByEmail: string | null;
  readonly createdAt: string;
  readonly publishedAt: string | null;
}

export interface AdminCourseVersionDetail extends AdminCourseVersionSummary {
  readonly snapshot: CourseStructuredContent;
}

export interface AdminMediaAssetSummary {
  readonly id: string;
  readonly courseId: string | null;
  readonly moduleNumber: number | null;
  readonly assetRole: CourseMediaRole;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly storageProvider: string;
  readonly storageObjectKey: string;
  readonly publicUrl: string | null;
  readonly accessClassification: MediaAccessClassification;
  readonly altText: string | null;
  readonly uploadedByUserId: string | null;
  readonly createdAt: string;
}

export interface CmsSectionBlock {
  readonly sectionKey: string;
  readonly heading: string;
  readonly subheading: string | null;
  readonly body: string;
  readonly ctaLabel: string | null;
  readonly ctaPath: string | null;
  readonly visible: boolean;
  readonly items: readonly {
    readonly title: string;
    readonly detail: string;
    readonly badge?: string | null;
  }[];
}

export interface CmsPageContent {
  readonly heroEyebrow: string | null;
  readonly heroTitle: string;
  readonly heroSubtitle: string | null;
  readonly primaryCtaLabel: string | null;
  readonly primaryCtaPath: string | null;
  readonly secondaryCtaLabel: string | null;
  readonly secondaryCtaPath: string | null;
  readonly bannerNotice: string | null;
  readonly seoTitle: string | null;
  readonly seoDescription: string | null;
  readonly sections: readonly CmsSectionBlock[];
}

export interface AdminCmsPageSummary {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly contentBlockGroup?: string;
  readonly status: CmsPageStatus;
  readonly publishedVersionNumber: number | null;
  readonly lockVersion: number;
  readonly publishedAt: string | null;
  readonly scheduledPublishAt?: string | null;
  readonly updatedAt: string;
  readonly draftContent: CmsPageContent;
  readonly publishedContent: CmsPageContent | null;
}

export interface AdminCmsPageVersionSummary {
  readonly id: string;
  readonly pageId: string;
  readonly versionNumber: number;
  readonly status: CmsPageStatus;
  readonly changeSummary: string;
  readonly contentSnapshot: CmsPageContent;
  readonly createdByUserId: string | null;
  readonly createdAt: string;
  readonly publishedAt: string | null;
  readonly scheduledPublishAt?: string | null;
}

export interface ListAdminCoursesParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: CourseStatus | '';
  categoryId?: string;
  featured?: 'true' | 'false' | '';
  aiPowered?: 'true' | 'false' | '';
  completeness?: CourseContentCompleteness | '';
  pricingType?: CoursePricingType | '';
  sortBy?: 'displayOrder' | 'name' | 'updatedAt' | 'status';
  sortDir?: 'asc' | 'desc';
}

// -----------------------------------------------------------------------------
// PHASE 3.0 — CRM LEADS, FOLLOW-UPS, COUNSELOR WORKSPACE & ADMISSIONS DTO TYPES
// -----------------------------------------------------------------------------

export const CRM_LEAD_STATUSES = [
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
] as const;

export type CrmLeadStatus = (typeof CRM_LEAD_STATUSES)[number];

export const CRM_LEAD_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'HOT'] as const;
export type CrmLeadPriority = (typeof CRM_LEAD_PRIORITIES)[number];

export const CRM_LEAD_TEMPERATURES = ['HOT', 'WARM', 'COLD'] as const;
export type CrmLeadTemperature = (typeof CRM_LEAD_TEMPERATURES)[number];

export function deriveDefaultLeadTemperature(
  priority?: string | null
): CrmLeadTemperature {
  if (priority === 'HOT') return 'HOT';
  if (priority === 'LOW') return 'COLD';
  return 'WARM';
}

export const CRM_LEAD_SOURCES = [
  'CAMPUS_WALKIN',
  'WEBSITE',
  'WEBSITE_CONTACT_FORM',
  'COURSE_ENQUIRY',
  'WEBSITE_ADMISSION_FORM',
  'WHATSAPP',
  'AI_CAREER_COUNSELOR',
  'CAREER_QUIZ',
  'LANDING_PAGES',
  'CAMPAIGN_LINKS_UTM',
  'PARTNER',
  'SOCIAL_MEDIA',
  'FACEBOOK_ADS',
  'INSTAGRAM',
  'SEMINAR',
  'REFERRAL',
  'PHONE_CALL',
  'NEWSPAPER_AD',
  'CAREER_PLACEMENT_CELL',
  'MANUAL_ADMIN',
] as const;
export type CrmLeadSource = (typeof CRM_LEAD_SOURCES)[number];

export const CRM_LEAD_SOURCE_LABELS: Record<CrmLeadSource, string> = {
  CAMPUS_WALKIN: 'Walk-in',
  WEBSITE: 'Website',
  WEBSITE_CONTACT_FORM: 'Website Contact Form',
  COURSE_ENQUIRY: 'Course Enquiry',
  WEBSITE_ADMISSION_FORM: 'Admission Form',
  WHATSAPP: 'WhatsApp',
  AI_CAREER_COUNSELOR: 'AI Career Counselor',
  CAREER_QUIZ: 'Career Quiz',
  LANDING_PAGES: 'Landing Pages',
  CAMPAIGN_LINKS_UTM: 'Campaign Links (UTM)',
  PARTNER: 'Authorized Partner Referral',
  SOCIAL_MEDIA: 'Social Media',
  FACEBOOK_ADS: 'Facebook Ads',
  INSTAGRAM: 'Instagram',
  SEMINAR: 'Seminar',
  REFERRAL: 'Referral',
  PHONE_CALL: 'Phone Call',
  NEWSPAPER_AD: 'Newspaper Ad',
  CAREER_PLACEMENT_CELL: 'Career Placement Cell',
  MANUAL_ADMIN: 'Manual Admin',
};

export function formatCrmSourceLabel(source: string): string {
  if (source in CRM_LEAD_SOURCE_LABELS) {
    return CRM_LEAD_SOURCE_LABELS[source as CrmLeadSource];
  }
  return source
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

export const CRM_FOLLOWUP_CHANNELS = [
  'CALL',
  'WHATSAPP',
  'EMAIL',
  'CAMPUS_VISIT',
  'ONLINE_COUNSELING',
  'NOTE',
] as const;
export type CrmFollowUpChannel = (typeof CRM_FOLLOWUP_CHANNELS)[number];

export const ADMISSION_STATUSES = [
  'PROVISIONAL',
  'CONFIRMED',
  'ACTIVE',
  'COMPLETED',
  'ON_HOLD',
  'CANCELLED',
] as const;
export type AdmissionStatus = (typeof ADMISSION_STATUSES)[number];

export const DIGITAL_ACCESS_STATUSES = [
  'PENDING_ACTIVATION',
  'ACTIVE',
  'EXPIRED',
  'REVOKED',
] as const;
export type DigitalAccessStatus = (typeof DIGITAL_ACCESS_STATUSES)[number];

export type CrmWorkspaceTab =
  | 'all'
  | 'my_leads'
  | 'today_followups'
  | 'overdue'
  | 'hot_leads';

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
  readonly temperature?: CrmLeadTemperature;
  readonly assignedCounselorId: string | null;
  readonly assignedCounselorLabel: string | null;
  readonly nextFollowUpAt: string | null;
  readonly nextAction?: string | null;
  readonly lastContactedAt: string | null;
  readonly message: string | null;
  readonly remarks?: string | null;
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

export const PLACEMENT_STATUSES = [
  'NOT_APPLICABLE',
  'SEEKING',
  'INTERVIEWING',
  'PLACED',
  'SELF_EMPLOYED',
] as const;
export type ReconciledPlacementStatus = (typeof PLACEMENT_STATUSES)[number];

export const STUDENT_DOCUMENT_TYPES = [
  'ADMISSION_FORM',
  'MARKSHEET',
  'ASSIGNMENT_PROJECT',
  'CERTIFICATE_COPY',
  'PLACEMENT_LETTER',
  'FEE_SLIP',
  'ACADEMIC_OTHER',
] as const;
export type ReconciledStudentDocumentType = (typeof STUDENT_DOCUMENT_TYPES)[number];

export interface ReconciledInstallmentEntry {
  readonly installmentNo: number;
  readonly amount: number;
  readonly paidDate: string | null;
  readonly receiptNo: string | null;
  readonly paymentMode: string | null;
  readonly transactionRef: string | null;
  readonly bankDetails: string | null;
}

export interface ReconciledModuleExamRecord {
  readonly moduleNo: number;
  readonly moduleTitle: string;
  readonly assignmentSubmitted: boolean;
  readonly maxMarks: number;
  readonly obtainedMarks: number;
  readonly examDate: string | null;
  readonly passed: boolean;
}

export interface ReconciledPlacementDetails {
  readonly companyName: string | null;
  readonly location: string | null;
  readonly jobRole: string | null;
  readonly salary: string | null;
  readonly placementDate: string | null;
  readonly status: ReconciledPlacementStatus;
}

export interface ReconciledStudentDocument {
  readonly id: string;
  readonly title: string;
  readonly documentType: ReconciledStudentDocumentType;
  readonly folderPath: string;
  readonly url: string | null;
  readonly fileName: string | null;
  readonly mimeType: string | null;
  readonly uploadedAt: string;
  readonly privateOnly: true;
}

export interface ReconciledRegisterFields {
  readonly registrationNo: string | null;
  readonly rollNo: string | null;
  readonly admissionDate: string | null;
  readonly guardianName: string | null;
  readonly guardianContact: string | null;
  readonly academicQualification: string | null;
  readonly batchTiming: string | null;
  readonly kitIssued: boolean;
  readonly kitIssuedDate: string | null;
  readonly studyMaterialIssued: boolean;
  readonly studyMaterialIssuedDate: string | null;
  readonly giftOffered: boolean;
  readonly giftNotes: string | null;
  readonly installmentsJson: readonly ReconciledInstallmentEntry[];
  readonly moduleExamRecordsJson: readonly ReconciledModuleExamRecord[];
  readonly overallPercentage: number | null;
  readonly finalGrade: string | null;
  readonly placementDetails: ReconciledPlacementDetails | null;
  readonly studentPhotoUrl: string | null;
  readonly documentsJson: readonly ReconciledStudentDocument[];
}

export const DEFAULT_RECONCILED_REGISTER_FIELDS: ReconciledRegisterFields = {
  registrationNo: null,
  rollNo: null,
  admissionDate: null,
  guardianName: null,
  guardianContact: null,
  academicQualification: null,
  batchTiming: null,
  kitIssued: false,
  kitIssuedDate: null,
  studyMaterialIssued: false,
  studyMaterialIssuedDate: null,
  giftOffered: false,
  giftNotes: null,
  installmentsJson: [],
  moduleExamRecordsJson: [],
  overallPercentage: null,
  finalGrade: null,
  placementDetails: null,
  studentPhotoUrl: null,
  documentsJson: [],
};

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

export interface ListCrmLeadsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: CrmLeadStatus | '';
  priority?: CrmLeadPriority | '';
  temperature?: CrmLeadTemperature | '';
  source?: CrmLeadSource | '';
  assignedCounselorId?: string;
  tab?: CrmWorkspaceTab;
}

export interface ListAdmissionsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: AdmissionStatus | '';
  digitalAccessStatus?: DigitalAccessStatus | '';
  learningMode?: 'Online' | 'Classroom' | 'Hybrid' | '';
}

export interface CreateCrmLeadPayload {
  fullName: string;
  mobile: string;
  email?: string | null;
  cityOrArea?: string | null;
  qualification?: string | null;
  organizationName?: string | null;
  courseSlug?: string | null;
  courseTitle?: string | null;
  learningMode?: 'Online' | 'Classroom' | 'Hybrid';
  source?: CrmLeadSource;
  sourceDetail?: string | null;
  priority?: CrmLeadPriority;
  temperature?: CrmLeadTemperature;
  assignedCounselorId?: string | null;
  nextFollowUpAt?: string | null;
  nextAction?: string | null;
  message?: string | null;
  remarks?: string | null;
}

export interface UpdateCrmLeadPayload {
  fullName?: string;
  mobile?: string;
  email?: string | null;
  cityOrArea?: string | null;
  qualification?: string | null;
  organizationName?: string | null;
  courseSlug?: string | null;
  courseTitle?: string | null;
  learningMode?: 'Online' | 'Classroom' | 'Hybrid';
  source?: CrmLeadSource;
  sourceDetail?: string | null;
  priority?: CrmLeadPriority;
  temperature?: CrmLeadTemperature;
  assignedCounselorId?: string | null;
  nextFollowUpAt?: string | null;
  nextAction?: string | null;
  message?: string | null;
  remarks?: string | null;
}

export interface ConvertLeadToAdmissionPayload {
  courseSlug: string;
  courseTitle: string;
  learningMode: 'Online' | 'Classroom' | 'Hybrid';
  batchCode?: string | null;
  campusLocation?: string | null;
  onlineFeeInr?: number | null;
  optionalClassroomOpted?: boolean;
  optionalClassroomFeeInr?: number | null;
  discountInr?: number;
  paymentSummaryNote?: string | null;
  digitalAccessStatus?: DigitalAccessStatus;
  digitalAccessMonths?: number | null;
  remarks?: string | null;
}

export interface EnrollExistingStudentPayload {
  studentId: string;
  courseId: string;
  courseTitle?: string | null;
  learningMode: 'ONLINE' | 'CLASSROOM' | 'HYBRID' | 'Online' | 'Classroom' | 'Hybrid';
  onlineFeeInr?: number | null;
  optionalClassroomOpted?: boolean;
  optionalClassroomFeeInr?: number | null;
  discountInr?: number;
  digitalAccessMonths?: number | null;
  digitalAccessStatus?: DigitalAccessStatus;
  batchId?: string | null;
  campusLocation?: string | null;
  paymentSummaryNote?: string | null;
  remarks?: string | null;
}

export interface UpdateAdmissionPayload extends Partial<ReconciledRegisterFields> {
  learningMode?: 'Online' | 'Classroom' | 'Hybrid';
  batchCode?: string | null;
  campusLocation?: string | null;
  onlineFeeInr?: number | null;
  optionalClassroomOpted?: boolean;
  optionalClassroomFeeInr?: number | null;
  discountInr?: number;
  paymentSummaryNote?: string | null;
  admissionStatus?: AdmissionStatus;
  digitalAccessStatus?: DigitalAccessStatus;
  digitalAccessMonths?: number | null;
  remarks?: string | null;
}

// -----------------------------------------------------------------------------
// PHASE 4.0 — STUDENT MANAGEMENT, FEES, RECEIPTS, REFUNDS & OFFICE FINANCE DTOs
// -----------------------------------------------------------------------------

export const STUDENT_STATUSES = [
  'ACTIVE',
  'ON_HOLD',
  'PAUSED',
  'COMPLETED',
  'DROPPED',
  'ALUMNI',
] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];

export const FEE_PLAN_TYPES = ['FULL', 'INSTALLMENT'] as const;
export type FeePlanType = (typeof FEE_PLAN_TYPES)[number];

export const FEE_PLAN_STATUSES = [
  'PENDING',
  'PARTIAL',
  'PAID',
  'OVERDUE',
  'REFUNDED',
] as const;
export type FeePlanStatus = (typeof FEE_PLAN_STATUSES)[number];

export const FEE_INSTALLMENT_STATUSES = [
  'UPCOMING',
  'DUE',
  'OVERDUE',
  'PAID',
  'WAIVED',
] as const;
export type FeeInstallmentStatus = (typeof FEE_INSTALLMENT_STATUSES)[number];

export const PAYMENT_MODES = [
  'CASH',
  'UPI',
  'BANK_TRANSFER',
  'CARD',
  'RAZORPAY',
  'CHEQUE',
] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const FEE_COMPONENTS = [
  'ONLINE_FEE',
  'OPTIONAL_CLASSROOM_FEE',
  'COMBINED',
] as const;
export type FeeComponent = (typeof FEE_COMPONENTS)[number];

export const EXPENSE_CATEGORIES = [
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
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type ExpenseApprovalStatus = (typeof EXPENSE_APPROVAL_STATUSES)[number];

export interface StudentProfileDto extends ReconciledRegisterFields {
  readonly studentId: string;
  readonly guardianName: string | null;
  readonly guardianMobile: string | null;
  readonly guardianRelation: string | null;
  readonly address: string | null;
  readonly status: StudentStatus;
  readonly remarks: string | null;
  readonly updatedByUserId: string | null;
  readonly updatedAt: string | null;
}

export interface StudentEnrollmentSummaryDto {
  readonly id: string;
  readonly enrollmentCode: string;
  readonly admissionId: string;
  readonly admissionNumber: string | null;
  readonly admissionStatus: AdmissionStatus | null;
  readonly courseId: string | null;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode: string | null;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly accessValidUntil: string | null;
  readonly createdAt: string;
}

export interface StudentSummaryDto {
  readonly id: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly mobile: string;
  readonly email: string | null;
  readonly dateOfBirth: string | null;
  readonly cityOrArea: string | null;
  readonly qualification: string | null;
  readonly status: StudentStatus;
  readonly guardianName: string | null;
  readonly guardianMobile: string | null;
  readonly enrollmentCount: number;
  readonly totalNetPayableInr: number;
  readonly totalPaidInr: number;
  readonly totalBalanceDueInr: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FeeInstallmentDto {
  readonly id: string;
  readonly feePlanId: string;
  readonly installmentNumber: number;
  readonly dueDate: string;
  readonly amountInr: number;
  readonly paidAmountInr: number;
  readonly remainingAmountInr: number;
  readonly status: FeeInstallmentStatus;
  readonly remarks: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StudentFeePlanDto {
  readonly id: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly courseId: string | null;
  readonly courseTitle: string;
  readonly onlineFeeInr: number;
  readonly optionalClassroomOpted: boolean;
  readonly optionalClassroomFeeInr: number;
  readonly grossFeeInr: number;
  readonly discountInr: number;
  readonly netPayableInr: number;
  readonly paidAmountInr: number;
  readonly balanceDueInr: number;
  readonly planType: FeePlanType;
  readonly status: FeePlanStatus;
  readonly notes: string | null;
  readonly installments: readonly FeeInstallmentDto[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FeePaymentReceiptDto {
  readonly id: string;
  readonly receiptNumber: string;
  readonly feePlanId: string;
  readonly installmentId: string | null;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly courseTitle: string;
  readonly feeComponent: FeeComponent;
  readonly amountInr: number;
  readonly paymentMode: PaymentMode;
  readonly transactionRef: string | null;
  readonly bankName: string | null;
  readonly depositDate: string | null;
  readonly paymentDate: string;
  readonly remarks: string | null;
  readonly recordedBy: string | null;
  readonly recordedByLabel: string | null;
  readonly refundedAmountInr: number;
  readonly isVoided: boolean;
  readonly voidReason: string | null;
  readonly supersededByReceiptNumber: string | null;
  readonly replacesReceiptNumber: string | null;
  readonly createdAt: string;
}

export interface FeeRefundDto {
  readonly id: string;
  readonly refundNumber: string;
  readonly paymentId: string;
  readonly receiptNumber: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly amountInr: number;
  readonly reason: string;
  readonly refundMode: PaymentMode;
  readonly approvedBy: string | null;
  readonly approvedByLabel: string | null;
  readonly refundedAt: string;
  readonly createdAt: string;
}

export interface OfficeExpenseDto {
  readonly id: string;
  readonly expenseNumber: string;
  readonly category: ExpenseCategory;
  readonly vendorName: string;
  readonly amountInr: number;
  readonly expenseDate: string;
  readonly paymentMode: PaymentMode;
  readonly description: string;
  readonly voucherAttachmentUrl?: string | null;
  readonly approvalStatus: ExpenseApprovalStatus;
  readonly recordedBy: string | null;
  readonly recordedByLabel: string | null;
  readonly approvedBy: string | null;
  readonly approvedByLabel: string | null;
  readonly approvedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BankDepositDto {
  readonly id: string;
  readonly depositCode: string;
  readonly amountInr: number;
  readonly bankAccountName: string;
  readonly depositDate: string;
  readonly slipOrUtrRef: string | null;
  readonly depositedBy: string | null;
  readonly notes: string | null;
  readonly recordedBy: string | null;
  readonly recordedByLabel: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export const PUBLIC_PAYMENT_METHODS = ['UPI_QR', 'RAZORPAY'] as const;
export type PublicPaymentMethod = (typeof PUBLIC_PAYMENT_METHODS)[number];

export const PAYMENT_SUBMISSION_STATUSES = [
  'PENDING_VERIFICATION',
  'VERIFIED',
  'REJECTED',
] as const;
export type FeePaymentSubmissionStatus =
  (typeof PAYMENT_SUBMISSION_STATUSES)[number];

export interface FeePaymentSubmissionDto {
  readonly id: string;
  readonly submissionRef: string;
  readonly paymentMethod: PublicPaymentMethod;
  readonly studentOrAdmissionId: string | null;
  readonly matchedStudentId: string | null;
  readonly matchedFeePlanId: string | null;
  readonly studentName: string;
  readonly mobile: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly amountInr: number;
  readonly utrOrReference: string;
  readonly gatewayOrderId: string | null;
  readonly gatewayPaymentId: string | null;
  readonly gatewaySignatureVerified: boolean;
  readonly paymentDate: string;
  readonly notes: string | null;
  readonly status: FeePaymentSubmissionStatus;
  readonly verifiedBy: string | null;
  readonly verifiedByLabel: string | null;
  readonly verifiedAt: string | null;
  readonly verificationRemark: string | null;
  readonly issuedReceiptId: string | null;
  readonly issuedReceiptNumber: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ListFeePaymentSubmissionsParams {
  page?: number;
  pageSize?: number;
  status?: FeePaymentSubmissionStatus | '';
  paymentMethod?: PublicPaymentMethod | '';
  search?: string;
}

export interface VerifyFeePaymentSubmissionPayload {
  decision: 'VERIFIED' | 'REJECTED';
  feePlanId?: string | null;
  issueReceipt?: boolean;
  verificationRemark?: string | null;
}

export interface PublicFeePaymentSubmitPayload {
  paymentMethod: PublicPaymentMethod;
  studentOrAdmissionId?: string | null;
  studentName: string;
  mobile: string;
  courseSlug: string;
  courseTitle: string;
  amountInr: number;
  utrOrReference: string;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  gatewaySignature?: string | null;
  paymentDate: string;
  notes?: string | null;
}

export interface PublicFeePaymentSubmitResponse {
  readonly ok: boolean;
  readonly submissionRef: string;
  readonly status: FeePaymentSubmissionStatus;
  readonly gatewaySignatureVerified: boolean;
  readonly submittedAtIst: string;
  readonly deduplicated: boolean;
}

export interface PublicPlacementRequestPayload {
  fullName: string;
  mobile: string;
  email?: string | null;
  cityOrArea?: string | null;
  learningTrack?: 'CLASSROOM' | 'ONLINE' | 'HYBRID';
  preferredRole?: string | null;
  studentOrAdmissionCode?: string | null;
  notes?: string | null;
}

export interface PublicPlacementRequestResponse {
  readonly ok: boolean;
  readonly enquiryRef: string;
  readonly requestRef: string;
  readonly deduplicated: boolean;
  readonly submittedAtIso: string;
  readonly studentSynced?: boolean;
}

export interface Student360Dto {
  readonly student: StudentSummaryDto;
  readonly profile: StudentProfileDto;
  readonly enrollments: readonly StudentEnrollmentSummaryDto[];
  readonly feePlans: readonly StudentFeePlanDto[];
  readonly receipts: readonly FeePaymentReceiptDto[];
  readonly refunds: readonly FeeRefundDto[];
}

export interface PaymentModeBreakdownDto {
  readonly paymentMode: PaymentMode;
  readonly totalInr: number;
  readonly count: number;
}

export interface FinanceSummaryKpisDto {
  readonly month: string;
  readonly totalCollectionsInr: number;
  readonly totalRefundsInr: number;
  readonly netCollectionsInr: number;
  readonly outstandingDuesInr: number;
  readonly overdueDuesInr: number;
  readonly monthlyRevenueInr: number;
  readonly approvedExpensesInr: number;
  readonly pendingExpensesInr: number;
  readonly monthlyApprovedExpensesInr: number;
  readonly netOperatingBalanceInr: number;
  readonly cashInHandInr: number;
  readonly bankBalanceInr: number;
  readonly totalBankDepositsInr: number;
  readonly activeFeePlansCount: number;
  readonly paidFeePlansCount: number;
  readonly overdueFeePlansCount: number;
  readonly totalReceiptsCount: number;
  readonly modeBreakdown: readonly PaymentModeBreakdownDto[];
}

export interface ListStudentsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: StudentStatus | '';
}

export interface UpdateStudentProfilePayload extends Partial<ReconciledRegisterFields> {
  fullName?: string;
  mobile?: string;
  email?: string | null;
  dateOfBirth?: string | null;
  qualification?: string | null;
  cityOrArea?: string | null;
  guardianName?: string | null;
  guardianMobile?: string | null;
  guardianRelation?: string | null;
  address?: string | null;
  status?: StudentStatus;
  remarks?: string | null;
}

export interface ListFeePlansParams {
  page?: number;
  pageSize?: number;
  studentId?: string;
  status?: FeePlanStatus | '';
  planType?: FeePlanType | '';
  search?: string;
}

export interface CreateFeePlanPayload {
  enrollmentId: string;
  studentId?: string;
  courseId?: string | null;
  onlineFeeInr: number;
  optionalClassroomOpted: boolean;
  optionalClassroomFeeInr: number;
  discountInr: number;
  planType: FeePlanType;
  notes?: string | null;
  installments?: readonly {
    installmentNumber?: number;
    dueDate: string;
    amountInr: number;
    remarks?: string | null;
  }[];
}

export interface UpdateFeePlanPayload {
  onlineFeeInr?: number;
  optionalClassroomOpted?: boolean;
  optionalClassroomFeeInr?: number;
  discountInr?: number;
  planType?: FeePlanType;
  notes?: string | null;
  installments?: readonly {
    installmentNumber?: number;
    dueDate: string;
    amountInr: number;
    remarks?: string | null;
  }[];
}

export interface RecordFeePaymentPayload {
  feePlanId: string;
  installmentId?: string | null;
  feeComponent?: FeeComponent;
  amountInr: number;
  paymentMode: PaymentMode;
  transactionRef?: string | null;
  bankName?: string | null;
  depositDate?: string | null;
  paymentDate?: string | null;
  remarks?: string | null;
}

export interface VoidAndReissueReceiptPayload {
  correctionReason: string;
  installmentId?: string | null;
  feeComponent?: FeeComponent;
  amountInr: number;
  paymentMode: PaymentMode;
  transactionRef?: string | null;
  bankName?: string | null;
  depositDate?: string | null;
  paymentDate?: string | null;
  remarks?: string | null;
}

export interface ListFeeReceiptsParams {
  page?: number;
  pageSize?: number;
  studentId?: string;
  feePlanId?: string;
  paymentMode?: PaymentMode | '';
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

export interface IssueFeeRefundPayload {
  paymentId: string;
  amountInr: number;
  reason: string;
  refundMode: PaymentMode;
  refundedAt?: string | null;
}

export interface ListFeeRefundsParams {
  page?: number;
  pageSize?: number;
  studentId?: string;
  paymentId?: string;
}

export interface ListOfficeExpensesParams {
  page?: number;
  pageSize?: number;
  category?: ExpenseCategory | '';
  approvalStatus?: ExpenseApprovalStatus | '';
  paymentMode?: PaymentMode | '';
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

export interface CreateOfficeExpensePayload {
  category: ExpenseCategory;
  vendorName: string;
  amountInr: number;
  expenseDate: string;
  paymentMode: PaymentMode;
  description: string;
  voucherAttachmentUrl?: string | null;
}

export interface UpdateOfficeExpensePayload {
  category?: ExpenseCategory;
  vendorName?: string;
  amountInr?: number;
  expenseDate?: string;
  paymentMode?: PaymentMode;
  description?: string;
  voucherAttachmentUrl?: string | null;
}

export interface ReviewOfficeExpensePayload {
  decision: 'APPROVED' | 'REJECTED';
  remarks?: string | null;
}

export interface ListBankDepositsParams {
  page?: number;
  pageSize?: number;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

export interface CreateBankDepositPayload {
  amountInr: number;
  bankAccountName: string;
  depositDate: string;
  slipOrUtrRef?: string | null;
  depositedBy?: string | null;
  notes?: string | null;
}

export interface UpdateBankDepositPayload {
  amountInr?: number;
  bankAccountName?: string;
  depositDate?: string;
  slipOrUtrRef?: string | null;
  depositedBy?: string | null;
  notes?: string | null;
}

// -----------------------------------------------------------------------------
// PHASE 5.0 — ACADEMIC BATCHES, TIMETABLE, ATTENDANCE & NOTICES DTO TYPES
// -----------------------------------------------------------------------------

export const ACADEMIC_BATCH_MODES = ['CLASSROOM', 'ONLINE', 'HYBRID'] as const;
export type AcademicBatchMode = (typeof ACADEMIC_BATCH_MODES)[number];

export const ACADEMIC_BATCH_STATUSES = [
  'UPCOMING',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
] as const;
export type AcademicBatchStatus = (typeof ACADEMIC_BATCH_STATUSES)[number];

export const TIMETABLE_DAYS_OF_WEEK = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
] as const;
export type TimetableDayOfWeek = (typeof TIMETABLE_DAYS_OF_WEEK)[number];

export const BATCH_ASSIGNMENT_STATUSES = [
  'ACTIVE',
  'TRANSFERRED',
  'DROPPED',
] as const;
export type BatchStudentAssignmentStatus =
  (typeof BATCH_ASSIGNMENT_STATUSES)[number];

export const ATTENDANCE_STATUSES = [
  'PRESENT',
  'ABSENT',
  'LATE',
  'EXCUSED',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const NOTICE_AUDIENCES = [
  'ALL',
  'STUDENTS',
  'FACULTY',
  'BATCH_SPECIFIC',
] as const;
export type NoticeAudience = (typeof NOTICE_AUDIENCES)[number];

export const NOTICE_PRIORITIES = ['NORMAL', 'IMPORTANT', 'URGENT'] as const;
export type NoticePriority = (typeof NOTICE_PRIORITIES)[number];

export interface AcademicsPaginatedResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages?: number;
}

export interface AcademicTimetableSlotInput {
  readonly dayOfWeek: TimetableDayOfWeek;
  readonly startTime: string;
  readonly endTime: string;
  readonly topicOrRoom: string;
  readonly facultyName: string;
}

export interface AcademicTimetableSlotDto extends AcademicTimetableSlotInput {
  readonly id: string;
  readonly batchId: string;
}

export interface BatchStudentRosterItemDto {
  readonly assignmentId: string;
  readonly batchId: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly studentMobile: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseTitle: string;
  readonly assignedDate: string;
  readonly status: BatchStudentAssignmentStatus;
  readonly transferNote: string | null;
  readonly attendedSessions: number;
  readonly totalSessions: number;
  readonly attendancePercent: number;
}

export interface AcademicBatchSummaryDto {
  readonly id: string;
  readonly batchCode: string;
  readonly batchName: string;
  readonly courseId: string | null;
  readonly courseTitle: string | null;
  readonly mode: AcademicBatchMode;
  readonly classroomLabel: string | null;
  readonly facultyName: string;
  readonly maxCapacity: number;
  readonly enrolledCount: number;
  readonly availableSeats: number;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly scheduleSummary: string | null;
  readonly status: AcademicBatchStatus;
  readonly slotCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AcademicBatchDetailDto extends AcademicBatchSummaryDto {
  readonly timetableSlots: readonly AcademicTimetableSlotDto[];
  readonly students: readonly BatchStudentRosterItemDto[];
}

export interface BatchAttendanceEntryDto {
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentCode: string;
  readonly status: AttendanceStatus | null;
  readonly remarks: string | null;
  readonly markedBy: string | null;
  readonly markedByLabel: string | null;
  readonly markedAt: string | null;
  readonly overallAttendancePercent: number;
}

export interface BatchAttendanceSheetDto {
  readonly batchId: string;
  readonly batchCode: string;
  readonly batchName: string;
  readonly attendanceDate: string;
  readonly summary: {
    readonly totalStudents: number;
    readonly markedCount: number;
    readonly presentCount: number;
    readonly absentCount: number;
    readonly lateCount: number;
    readonly excusedCount: number;
    readonly attendancePercent: number;
  };
  readonly entries: readonly BatchAttendanceEntryDto[];
}

export interface AcademicNoticeDto {
  readonly id: string;
  readonly noticeCode: string;
  readonly title: string;
  readonly body: string;
  readonly audience: NoticeAudience;
  readonly batchId: string | null;
  readonly batchCode: string | null;
  readonly batchName: string | null;
  readonly priority: NoticePriority;
  readonly publishedAt: string;
  readonly expiresAt: string | null;
  readonly isActive: boolean;
  readonly createdBy: string | null;
  readonly createdByLabel: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AcademicsOverviewKpisDto {
  readonly date: string;
  readonly totalBatches: number;
  readonly activeBatches: number;
  readonly upcomingBatches: number;
  readonly totalSeatedStudents: number;
  readonly totalCapacitySeats: number;
  readonly seatUtilizationPercent: number;
  readonly todayAttendanceMarkedCount: number;
  readonly todayPresentOrLateCount: number;
  readonly todayAttendancePercent: number;
  readonly activeNoticesCount: number;
  readonly urgentNoticesCount: number;
}

export interface ListAcademicBatchesParams {
  page?: number;
  pageSize?: number;
  status?: AcademicBatchStatus | '';
  mode?: AcademicBatchMode | '';
  courseId?: string;
  search?: string;
}

export interface CreateAcademicBatchPayload {
  batchCode?: string;
  batchName: string;
  courseId?: string | null;
  mode: AcademicBatchMode;
  classroomLabel?: string | null;
  facultyName: string;
  maxCapacity: number;
  startDate: string;
  endDate?: string | null;
  scheduleSummary?: string | null;
  status?: AcademicBatchStatus;
  timetableSlots?: readonly AcademicTimetableSlotInput[];
}

export interface UpdateAcademicBatchPayload {
  batchName?: string;
  courseId?: string | null;
  mode?: AcademicBatchMode;
  classroomLabel?: string | null;
  facultyName?: string;
  maxCapacity?: number;
  startDate?: string;
  endDate?: string | null;
  scheduleSummary?: string | null;
  status?: AcademicBatchStatus;
  timetableSlots?: readonly AcademicTimetableSlotInput[];
}

export interface AssignBatchStudentPayload {
  studentId: string;
  enrollmentId: string;
  assignedDate?: string;
  transferNote?: string | null;
}

export interface MarkBatchAttendancePayload {
  attendanceDate: string;
  entries: readonly {
    studentId: string;
    status: AttendanceStatus;
    remarks?: string | null;
  }[];
}

export interface ListAcademicNoticesParams {
  page?: number;
  pageSize?: number;
  audience?: NoticeAudience | '';
  priority?: NoticePriority | '';
  batchId?: string;
  activeOnly?: boolean;
  search?: string;
}

export interface CreateAcademicNoticePayload {
  title: string;
  body: string;
  audience: NoticeAudience;
  batchId?: string | null;
  priority: NoticePriority;
  publishedAt?: string;
  expiresAt?: string | null;
}

export interface UpdateAcademicNoticePayload {
  title?: string;
  body?: string;
  audience?: NoticeAudience;
  batchId?: string | null;
  priority?: NoticePriority;
  publishedAt?: string;
  expiresAt?: string | null;
}

// =============================================================================
// PHASE 6.0 — STUDENT LMS, MODULES, LESSONS, VIEW-ONLY MATERIALS & ASSIGNMENTS
// =============================================================================

export const LMS_LESSON_CONTENT_TYPES = [
  'VIDEO',
  'READING',
  'PDF_NOTE',
  'PRESENTATION',
  'PRACTICE',
  'RECORDED_CLASS',
  'QUIZ',
] as const;

export type LmsLessonContentType = (typeof LMS_LESSON_CONTENT_TYPES)[number];

export const LMS_STUDY_MATERIAL_RESOURCE_TYPES = [
  'EBOOK',
  'PDF_NOTES',
  'WORKBOOK',
  'SLIDES',
  'AUDIO',
] as const;

export type LmsStudyMaterialResourceType =
  (typeof LMS_STUDY_MATERIAL_RESOURCE_TYPES)[number];

export const LMS_LESSON_PROGRESS_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
] as const;

export type LmsLessonProgressStatus =
  (typeof LMS_LESSON_PROGRESS_STATUSES)[number];

export const LMS_ASSIGNMENT_SUBMISSION_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'GRADED',
  'RESUBMIT_REQUIRED',
] as const;

export type LmsAssignmentSubmissionStatus =
  (typeof LMS_ASSIGNMENT_SUBMISSION_STATUSES)[number];

export type LmsGradingStatus = 'GRADED' | 'RESUBMIT_REQUIRED';

export interface LmsPaginatedResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface StudentIdentityDto {
  readonly studentId: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly mobile: string;
}

export interface LmsCourseOverviewItemDto {
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly moduleCount: number;
  readonly publishedModuleCount: number;
  readonly lessonCount: number;
  readonly publishedLessonCount: number;
  readonly materialCount: number;
  readonly assignmentCount: number;
  readonly pendingSubmissionsCount: number;
  readonly activeLearnersCount: number;
}

export interface LmsLessonDto {
  readonly id: string;
  readonly moduleId: string;
  readonly courseId: string;
  readonly lessonNumber: number;
  readonly title: string;
  readonly contentType: LmsLessonContentType;
  readonly summary: string | null;
  readonly bodyMarkdown: string | null;
  readonly videoEmbedUrl: string | null;
  readonly durationMinutes: number;
  readonly isPreview: boolean;
  readonly isPublished: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LmsModuleDto {
  readonly id: string;
  readonly courseId: string;
  readonly moduleNumber: number;
  readonly title: string;
  readonly description: string | null;
  readonly isPublished: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly lessons: readonly LmsLessonDto[];
}

export const LMS_LICENSE_TIERS = [
  'STUDENT_INDIVIDUAL',
  'FRANCHISEE_PARTNER',
] as const;

export type LmsLicenseTier = (typeof LMS_LICENSE_TIERS)[number];

export interface LmsStudyMaterialDto {
  readonly id: string;
  readonly materialCode: string;
  readonly courseId: string;
  readonly moduleId: string | null;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly resourceType: LmsStudyMaterialResourceType;
  readonly viewOnlyUrl: string;
  readonly versionLabel: string;
  readonly versionNotes?: string | null;
  readonly durationMinutes?: number | null;
  readonly topicNotes?: string | null;
  readonly licenseTier: LmsLicenseTier;
  readonly allowOfflineVault: boolean;
  readonly allowAuthorizedPrint: boolean;
  readonly maxDevices: number;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LmsDrmDeviceDto {
  readonly id: string;
  readonly studentId: string;
  readonly deviceIdMasked: string;
  readonly deviceLabel: string;
  readonly userAgentSummary: string | null;
  readonly registeredAt: string;
  readonly lastSeenAt: string;
  readonly isActive: boolean;
}

export interface LmsDrmDeviceSummaryDto {
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly maxDevices: number;
  readonly activeDeviceCount: number;
  readonly devices: readonly LmsDrmDeviceDto[];
}

export interface LmsDrmDeviceRegistrationResultDto {
  readonly device: LmsDrmDeviceDto;
  readonly activeDeviceCount: number;
  readonly maxDevices: number;
  readonly newlyRegistered: boolean;
}

export interface LmsDrmResetResultDto {
  readonly studentId: string;
  readonly studentCode: string;
  readonly revokedCount: number;
  readonly resetAt: string;
}

export interface LmsDrmWatermarkDto {
  readonly licenseTier: LmsLicenseTier;
  readonly holderName: string;
  readonly holderId: string;
  readonly maskedMobile: string;
  readonly partnerInstituteName: string | null;
  readonly licensedTerritory: string | null;
  readonly timestampIst: string;
  readonly noticeText: string;
  readonly watermarkLinePrimary: string;
  readonly watermarkLineSecondary: string;
}

export interface LmsDrmVaultWrappingDto {
  readonly algorithm: 'AES-GCM';
  readonly keyLengthBits: 256;
  readonly kdf: 'PBKDF2-SHA256';
  readonly iterations: number;
  readonly keyId: string;
  readonly saltBase64: string;
  readonly vaultExpiresAt: string;
}

export interface LmsDrmProtectedPageDto {
  readonly pageNumber: number;
  readonly heading: string;
  readonly sections: readonly string[];
  readonly keyTakeaway: string;
}

export interface LmsDrmProtectedDocumentDto {
  readonly materialId: string;
  readonly materialCode: string;
  readonly courseTitle: string;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly resourceType: LmsStudyMaterialResourceType;
  readonly versionLabel: string;
  readonly versionNotes?: string | null;
  readonly googleDrivePreviewUrl?: string | null;
  readonly accessValidUntil?: string | null;
  readonly totalPages: number;
  readonly pages: readonly LmsDrmProtectedPageDto[];
}

export interface LmsDrmContentTokenDto {
  readonly contentToken: string;
  readonly streamRef: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly licensePolicy: {
    readonly licenseTier: LmsLicenseTier;
    readonly allowOfflineVault: boolean;
    readonly allowAuthorizedPrint: boolean;
    readonly maxDevices: number;
    readonly activeDeviceCount: number;
  };
  readonly watermark: LmsDrmWatermarkDto;
  readonly vaultWrapping: LmsDrmVaultWrappingDto;
  readonly protectedDocument: LmsDrmProtectedDocumentDto;
}

export interface LmsDrmOfflineVaultSyncResultDto {
  readonly synced: boolean;
  readonly materialCode: string;
  readonly vaultExpiresAt: string;
  readonly activeDeviceCount: number;
  readonly maxDevices: number;
}

export interface LmsAssignmentDto {
  readonly id: string;
  readonly assignmentCode: string;
  readonly courseId: string;
  readonly moduleId: string | null;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly instructions: string;
  readonly maxMarks: number;
  readonly passingMarks: number;
  readonly dueDaysFromEnrolment: number | null;
  readonly isPublished: boolean;
  readonly submissionCount: number;
  readonly pendingReviewCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AdminLmsCourseCurriculumDto {
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly modules: readonly LmsModuleDto[];
  readonly studyMaterials: readonly LmsStudyMaterialDto[];
  readonly assignments: readonly LmsAssignmentDto[];
}

export interface LmsAssignmentSubmissionDto {
  readonly id: string;
  readonly assignmentId: string;
  readonly assignmentCode: string;
  readonly assignmentTitle: string;
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly maxMarks: number;
  readonly passingMarks: number;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly submissionText: string;
  readonly attachmentRef: string | null;
  readonly status: LmsAssignmentSubmissionStatus;
  readonly marksAwarded: number | null;
  readonly passed: boolean | null;
  readonly facultyFeedback: string | null;
  readonly gradedBy: string | null;
  readonly gradedByLabel: string | null;
  readonly submittedAt: string;
  readonly gradedAt: string | null;
  readonly updatedAt: string;
}

export interface StudentResumeLearningDto {
  readonly courseId: string;
  readonly courseTitle: string;
  readonly moduleId: string;
  readonly moduleTitle: string;
  readonly lessonId: string;
  readonly lessonTitle: string;
  readonly contentType: LmsLessonContentType;
  readonly watchSeconds: number;
  readonly status: LmsLessonProgressStatus;
}

export interface StudentDashboardCourseCardDto {
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode: string | null;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly digitalAccessGranted: boolean;
  readonly accessValidUntil: string | null;
  readonly totalPublishedLessons: number;
  readonly completedLessons: number;
  readonly completionPercent: number;
  readonly pendingAssignmentsCount: number;
  readonly gradedAssignmentsCount: number;
  readonly nextLesson: StudentResumeLearningDto | null;
}

export interface StudentDashboardNotificationDto {
  readonly id: string;
  readonly noticeCode: string;
  readonly title: string;
  readonly body: string;
  readonly audience: NoticeAudience;
  readonly priority: NoticePriority;
  readonly targetLabel: string;
  readonly publishedAt: string;
}

export interface StudentDashboardSummaryDto {
  readonly student: StudentIdentityDto;
  readonly kpis: {
    readonly enrolledActiveCoursesCount: number;
    readonly overallCompletionPercent: number;
    readonly completedLessonsCount: number;
    readonly totalPublishedLessonsCount: number;
    readonly pendingAssignmentsCount: number;
    readonly attendancePercent: number;
    readonly attendedSessions: number;
    readonly totalAttendanceSessions: number;
    readonly totalFeeNetPayableInr: number;
    readonly totalFeePaidInr: number;
    readonly totalFeeBalanceDueInr: number;
    readonly upcomingAssessmentsCount?: number;
    readonly issuedCertificatesCount?: number;
    readonly openSupportTicketsCount?: number;
  };
  readonly resumeLearning: StudentResumeLearningDto | null;
  readonly enrolledCourses: readonly StudentDashboardCourseCardDto[];
  readonly notifications?: readonly StudentDashboardNotificationDto[];
}

export interface StudentLearningHistoryEntryDto {
  readonly id: string;
  readonly kind: 'LESSON' | 'ASSIGNMENT' | 'ASSESSMENT' | 'CERTIFICATE';
  readonly title: string;
  readonly courseTitle: string;
  readonly statusLabel: string;
  readonly detail: string;
  readonly occurredAt: string;
}

export interface StudentAccountSummaryDto {
  readonly student: StudentIdentityDto & {
    readonly cityOrArea: string | null;
    readonly qualification: string | null;
    readonly guardianName: string | null;
    readonly address: string | null;
  };
  readonly enrollments: readonly {
    readonly enrollmentId: string;
    readonly enrollmentCode: string;
    readonly courseId: string;
    readonly courseTitle: string;
    readonly learningMode: string;
    readonly batchCode: string | null;
    readonly digitalAccessStatus: DigitalAccessStatus;
    readonly enrolledAt: string;
    readonly accessValidUntil: string | null;
    readonly daysRemaining: number | null;
  }[];
  readonly learningHistory: readonly StudentLearningHistoryEntryDto[];
  readonly supportTickets: readonly {
    readonly id: string;
    readonly category:
      | 'ACADEMIC'
      | 'FEES'
      | 'TECHNICAL'
      | 'LMS_ACCESS'
      | 'CERTIFICATE'
      | 'GENERAL'
      | 'COUNSELOR_NOTE';
    readonly subject: string;
    readonly message: string;
    readonly priority: 'LOW' | 'MEDIUM' | 'HIGH';
    readonly status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
    readonly assignedTo: string;
    readonly resolutionNote: string | null;
    readonly createdAt: string;
    readonly updatedAt: string;
  }[];
  readonly security: {
    readonly lastPasswordChangedAt: string | null;
    readonly passwordPolicySummary: string;
    readonly minPasswordLength: number;
    readonly requireUppercase: boolean;
    readonly requireNumber: boolean;
    readonly requireSpecialChar: boolean;
  };
}

export interface StudentCoursePlayerLessonDto {
  readonly id: string;
  readonly moduleId: string;
  readonly lessonNumber: number;
  readonly title: string;
  readonly contentType: LmsLessonContentType;
  readonly summary: string | null;
  readonly bodyMarkdown: string | null;
  readonly videoEmbedUrl: string | null;
  readonly durationMinutes: number;
  readonly isPreview: boolean;
  readonly progress: {
    readonly status: LmsLessonProgressStatus;
    readonly watchSeconds: number;
    readonly watchPercent?: number;
    readonly watchThresholdMet?: boolean;
    readonly completedAt: string | null;
    readonly updatedAt: string | null;
  };
}

export interface StudentCoursePlayerModuleDto {
  readonly id: string;
  readonly moduleNumber: number;
  readonly title: string;
  readonly description: string | null;
  readonly completedLessons: number;
  readonly totalLessons: number;
  readonly isLocked?: boolean;
  readonly lockReason?: string | null;
  readonly practicalSubmitted?: boolean;
  readonly moduleTestPassed?: boolean;
  readonly lessons: readonly StudentCoursePlayerLessonDto[];
}

export interface StudentCoursePlayerAssignmentDto {
  readonly id: string;
  readonly assignmentCode: string;
  readonly moduleId: string | null;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly instructions: string;
  readonly maxMarks: number;
  readonly passingMarks: number;
  readonly dueDaysFromEnrolment: number | null;
  readonly submission: {
    readonly id: string;
    readonly status: LmsAssignmentSubmissionStatus;
    readonly submissionText: string;
    readonly attachmentRef: string | null;
    readonly marksAwarded: number | null;
    readonly passed: boolean | null;
    readonly facultyFeedback: string | null;
    readonly submittedAt: string;
    readonly gradedAt: string | null;
  } | null;
}

export interface StudentCoursePlayerDto {
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseSlug: string;
  readonly courseTitle: string;
  readonly learningMode: string;
  readonly batchCode: string | null;
  readonly digitalAccessStatus: DigitalAccessStatus;
  readonly digitalAccessGranted: boolean;
  readonly enrolledAt?: string | null;
  readonly accessValidUntil: string | null;
  readonly totalPublishedLessons: number;
  readonly completedLessons: number;
  readonly completionPercent: number;
  readonly modules: readonly StudentCoursePlayerModuleDto[];
  readonly studyMaterials: readonly LmsStudyMaterialDto[];
  readonly assignments: readonly StudentCoursePlayerAssignmentDto[];
}

export interface StudentLessonProgressResultDto {
  readonly id: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly lessonId: string;
  readonly status: LmsLessonProgressStatus;
  readonly watchSeconds: number;
  readonly completedAt: string | null;
  readonly updatedAt: string;
  readonly completedLessons: number;
  readonly totalPublishedLessons: number;
  readonly courseCompletionPercent: number;
  readonly newlyCompleted: boolean;
}

export interface ListAdminLmsCoursesParams {
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface CreateLmsModulePayload {
  moduleNumber: number;
  title: string;
  description?: string | null;
  isPublished?: boolean;
}

export interface UpdateLmsModulePayload {
  moduleNumber?: number;
  title?: string;
  description?: string | null;
  isPublished?: boolean;
}

export interface CreateLmsLessonPayload {
  lessonNumber: number;
  title: string;
  contentType: LmsLessonContentType;
  summary?: string | null;
  bodyMarkdown?: string | null;
  videoEmbedUrl?: string | null;
  durationMinutes?: number;
  isPreview?: boolean;
  isPublished?: boolean;
}

export interface UpdateLmsLessonPayload {
  lessonNumber?: number;
  title?: string;
  contentType?: LmsLessonContentType;
  summary?: string | null;
  bodyMarkdown?: string | null;
  videoEmbedUrl?: string | null;
  durationMinutes?: number;
  isPreview?: boolean;
  isPublished?: boolean;
}

export interface CreateLmsStudyMaterialPayload {
  moduleId?: string | null;
  title: string;
  resourceType: LmsStudyMaterialResourceType;
  viewOnlyUrl: string;
  versionLabel?: string;
  versionNotes?: string | null;
  durationMinutes?: number | null;
  topicNotes?: string | null;
  licenseTier?: LmsLicenseTier;
  allowOfflineVault?: boolean;
  allowAuthorizedPrint?: boolean;
  maxDevices?: number;
  isActive?: boolean;
}

export interface UpdateLmsStudyMaterialPayload {
  moduleId?: string | null;
  title?: string;
  resourceType?: LmsStudyMaterialResourceType;
  viewOnlyUrl?: string;
  versionLabel?: string;
  versionNotes?: string | null;
  durationMinutes?: number | null;
  topicNotes?: string | null;
  licenseTier?: LmsLicenseTier;
  allowOfflineVault?: boolean;
  allowAuthorizedPrint?: boolean;
  maxDevices?: number;
  isActive?: boolean;
}

export interface CreateLmsAssignmentPayload {
  moduleId?: string | null;
  title: string;
  instructions: string;
  maxMarks?: number;
  passingMarks?: number;
  dueDaysFromEnrolment?: number | null;
  isPublished?: boolean;
}

export interface UpdateLmsAssignmentPayload {
  moduleId?: string | null;
  title?: string;
  instructions?: string;
  maxMarks?: number;
  passingMarks?: number;
  dueDaysFromEnrolment?: number | null;
  isPublished?: boolean;
}

export interface ListLmsSubmissionsParams {
  page?: number;
  pageSize?: number;
  courseId?: string;
  assignmentId?: string;
  status?: LmsAssignmentSubmissionStatus | '';
  search?: string;
}

export interface GradeLmsSubmissionPayload {
  status: LmsGradingStatus;
  marksAwarded?: number | null;
  facultyFeedback: string;
}

export interface UpdateStudentLessonProgressPayload {
  status: LmsLessonProgressStatus;
  watchSeconds?: number;
}

export interface SubmitStudentAssignmentPayload {
  submissionText: string;
  attachmentRef?: string | null;
}

// ============================================================================
// PHASE 7.0 — EXAMINATION, ONLINE ASSESSMENTS & QR-VERIFIABLE CERTIFICATES
// ============================================================================

export type ExamDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type AssessmentType = 'MODULE_MCQ' | 'FINAL_EXAM';
export type CertificateStatus = 'VALID' | 'REVOKED';
export type CertificateGrade = 'A' | 'B' | 'C' | 'D' | 'E';

export interface ExamQuestionDto {
  readonly id: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly moduleNumber: number;
  readonly questionText: string;
  readonly options: readonly string[];
  readonly correctOptionIndex: number;
  readonly marks: number;
  readonly explanation: string | null;
  readonly difficulty: ExamDifficulty;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateExamQuestionPayload {
  courseId: string;
  moduleNumber: number;
  questionText: string;
  options: [string, string, string, string];
  correctOptionIndex: number;
  marks: number;
  explanation?: string | null;
  difficulty: ExamDifficulty;
  isActive?: boolean;
}

export interface UpdateExamQuestionPayload {
  moduleNumber?: number;
  questionText?: string;
  options?: [string, string, string, string];
  correctOptionIndex?: number;
  marks?: number;
  explanation?: string | null;
  difficulty?: ExamDifficulty;
  isActive?: boolean;
}

export interface BulkImportQuestionRowPayload {
  courseId?: string;
  courseCode?: string;
  slug?: string;
  moduleNumber?: number;
  questionText: string;
  options: [string, string, string, string];
  correctOptionIndex: number;
  marks?: number;
  difficulty?: ExamDifficulty;
  explanation?: string | null;
  isActive?: boolean;
}

export interface BulkImportQuestionErrorDto {
  readonly rowNumber: number;
  readonly message: string;
}

export interface BulkImportQuestionsResultDto {
  readonly importedCount: number;
  readonly skippedCount: number;
  readonly questions: readonly ExamQuestionDto[];
  readonly errors: readonly BulkImportQuestionErrorDto[];
}

export interface AssessmentDto {
  readonly id: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly title: string;
  readonly assessmentType: AssessmentType;
  readonly moduleNumber: number | null;
  readonly durationMinutes: number;
  readonly passingPercentage: number;
  readonly maxAttempts: number;
  readonly questionCount: number;
  readonly availableQuestionCount: number;
  readonly isPublished: boolean;
  readonly createdBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateAssessmentPayload {
  courseId: string;
  title: string;
  assessmentType: AssessmentType;
  moduleNumber?: number | null;
  durationMinutes: number;
  passingPercentage: number;
  maxAttempts: number;
  questionCount: number;
  isPublished?: boolean;
}

export interface UpdateAssessmentPayload {
  title?: string;
  assessmentType?: AssessmentType;
  moduleNumber?: number | null;
  durationMinutes?: number;
  passingPercentage?: number;
  maxAttempts?: number;
  questionCount?: number;
  isPublished?: boolean;
}

export interface AdminExamResultDto {
  readonly attemptId: string;
  readonly assessmentId: string;
  readonly assessmentTitle: string;
  readonly assessmentType: AssessmentType;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly attemptNumber: number;
  readonly scoreObtained: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passed: boolean;
  readonly startedAt: string;
  readonly submittedAt: string | null;
}

export interface StudentAttemptSummaryDto {
  readonly attemptId: string;
  readonly attemptNumber: number;
  readonly scoreObtained: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passed: boolean;
  readonly startedAt: string;
  readonly submittedAt: string | null;
}

export interface StudentExamListItemDto {
  readonly assessmentId: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly title: string;
  readonly assessmentType: AssessmentType;
  readonly moduleNumber: number | null;
  readonly durationMinutes: number;
  readonly passingPercentage: number;
  readonly maxAttempts: number;
  readonly questionCount: number;
  readonly attemptsUsed: number;
  readonly attemptsRemaining: number;
  readonly bestPercentage: number | null;
  readonly passed: boolean;
  readonly isLocked?: boolean;
  readonly lockReason?: string | null;
  readonly latestAttempt: StudentAttemptSummaryDto | null;
  readonly attempts: readonly StudentAttemptSummaryDto[];
}

export interface StudentExamQuestionItem {
  readonly id: string;
  readonly moduleNumber: number;
  readonly questionText: string;
  readonly options: readonly string[];
  readonly marks: number;
  readonly difficulty: ExamDifficulty;
}

export interface StartedStudentExamAttemptDto {
  readonly attemptId: string;
  readonly assessmentId: string;
  readonly assessmentTitle: string;
  readonly assessmentType: AssessmentType;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly enrollmentId: string;
  readonly attemptNumber: number;
  readonly durationMinutes: number;
  readonly passingPercentage: number;
  readonly startedAt: string;
  readonly expiresAt: string;
  readonly totalMarks: number;
  readonly questions: readonly StudentExamQuestionItem[];
}

export interface GradedQuestionBreakdownItem {
  readonly questionId: string;
  readonly questionText: string;
  readonly options: readonly string[];
  readonly selectedOptionIndex: number | null;
  readonly correctOptionIndex: number;
  readonly isCorrect: boolean;
  readonly marksAwarded: number;
  readonly maxMarks: number;
  readonly explanation: string | null;
}

export interface SubmittedStudentExamResultDto {
  readonly attemptId: string;
  readonly assessmentId: string;
  readonly assessmentTitle: string;
  readonly assessmentType: AssessmentType;
  readonly studentCode: string;
  readonly enrollmentCode: string;
  readonly attemptNumber: number;
  readonly scoreObtained: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passingPercentage: number;
  readonly passed: boolean;
  readonly grade: CertificateGrade | 'F';
  readonly startedAt: string;
  readonly submittedAt: string;
  readonly questionBreakdown: readonly GradedQuestionBreakdownItem[];
}

export interface MarksheetStageScoreDto {
  readonly assessmentId: string;
  readonly title: string;
  readonly assessmentType: AssessmentType;
  readonly scoreObtained: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passingPercentage: number;
  readonly passed: boolean;
}

export interface CertificateDetailDto {
  readonly id: string;
  readonly certificateNumber: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly grade: CertificateGrade;
  readonly percentage: number;
  readonly resultLabel: 'PASS';
  readonly issuedAt: string;
  readonly issuedBy: string | null;
  readonly issuedByLabel: string | null;
  readonly feeOverrideByOwner: boolean;
  readonly feeOverrideReason: string | null;
  readonly status: CertificateStatus;
  readonly revocationReason: string | null;
  readonly revokedAt: string | null;
  readonly stageScores: readonly MarksheetStageScoreDto[];
}

export interface CertificateEligibilityCandidateDto {
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly requiredAssessmentCount: number;
  readonly passedAssessmentCount: number;
  readonly allStagesPassed: boolean;
  readonly aggregatePercentage: number;
  readonly computedGrade: CertificateGrade | 'F';
  readonly balanceDueInr: number;
  readonly feesCleared: boolean;
  readonly isEligibleWithoutOverride: boolean;
  readonly canIssueWithOwnerOverride: boolean;
  readonly blockingReasons: readonly string[];
  readonly existingValidCertificateNumber: string | null;
  readonly stageScores: readonly MarksheetStageScoreDto[];
}

export interface IssueCertificatePayload {
  studentId: string;
  enrollmentId: string;
  courseId?: string;
  ownerFeeOverride?: boolean;
  ownerFeeOverrideReason?: string;
}

export interface RevokeCertificatePayload {
  revocationReason: string;
}

export interface PublicVerifiedCertificateDto {
  readonly certificateNumber: string;
  readonly studentName: string;
  readonly courseName: string;
  readonly issuedAt: string;
  readonly grade: CertificateGrade;
  readonly result: 'PASS';
  readonly status: CertificateStatus;
  readonly revokedAt?: string | null;
  readonly revocationReason?: string | null;
  readonly certificateKind?: 'COURSE' | 'WORKSHOP';
  readonly institutionName?: string | null;
  readonly workshopDate?: string | null;
  readonly durationOrCredits?: string | null;
  readonly remarks?: string | null;
}

export interface PublicCertificateVerificationResult {
  readonly found: boolean;
  readonly status: 'VALID' | 'REVOKED' | 'NOT_FOUND';
  readonly certificate: PublicVerifiedCertificateDto | null;
}

export interface WorkshopCertificateDto {
  readonly id: string;
  readonly certificateNumber: string;
  readonly batchId: string;
  readonly participantName: string;
  readonly workshopTitle: string;
  readonly institutionName: string;
  readonly workshopDate: string;
  readonly durationOrCredits: string;
  readonly remarks: string | null;
  readonly issuedAt: string;
  readonly issuedBy: string | null;
  readonly issuedByLabel: string | null;
  readonly status: CertificateStatus;
  readonly revocationReason: string | null;
  readonly revokedAt: string | null;
}

export interface BulkWorkshopCertificateRowPayload {
  participantName: string;
  workshopTitle: string;
  institutionName: string;
  workshopDate: string;
  durationOrCredits?: string;
  remarks?: string;
}

export interface BulkGenerateWorkshopCertificatesPayload {
  batchLabel?: string;
  rows: readonly BulkWorkshopCertificateRowPayload[];
}

export interface BulkGenerateWorkshopCertificatesResultDto {
  readonly batchId: string;
  readonly generatedCount: number;
  readonly certificates: readonly WorkshopCertificateDto[];
  readonly skippedRows: readonly {
    readonly rowIndex: number;
    readonly reason: string;
  }[];
}

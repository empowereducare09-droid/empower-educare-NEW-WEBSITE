/**
 * EMPOWER EDUCARE — CENTRAL COURSE MASTER TYPE SYSTEM (PHASE 3A / 3D)
 *
 * Independent, strictly nullable TypeScript interfaces for the official
 * 20-course Central Course Master, supporting full owner-approved syllabus,
 * learning & assessment structure, and course-specific policies.
 *
 * GOVERNANCE RULES:
 * - Completely independent of legacy `Course` in `src/types/index.ts`.
 * - Never fabricates unavailable fees, durations, codes, syllabi, policies, or EDU-OS IDs.
 * - Keeps Online Course Fee strictly separate from Optional Classroom Training.
 * - Keeps Academic Duration strictly separate from Digital Access Validity.
 * - Keeps Classroom Training Duration strictly separate from Installment Count.
 * - Enforces Read-Only Enrolled Student Study Material & Restricted B2B White-Label policy.
 */

/** Explicit monetary value type in Indian Rupees (INR). */
export type InrAmount = number;

export type CourseMasterLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type VerificationStatus =
  | 'owner_verified'
  | 'partial_verified'
  | 'pending_owner_input';

export type PublicationStatus =
  | 'published_full'
  | 'published_catalogue_only'
  | 'draft_hidden';

/**
 * Approved category registry item.
 * Course categories remain `null` on records until officially confirmed by the owner.
 */
export interface CourseMasterCategory {
  readonly id: string;
  readonly slug: string;
  readonly label: string;
  readonly approved: boolean;
}

/** Structured syllabus topic with optional owner-approved subtopics. */
export interface CourseSyllabusTopicGroup {
  readonly topicTitle: string;
  readonly subtopics: readonly string[];
}

export interface CourseModuleDetail {
  readonly moduleNumber: number;
  readonly title: string;
  readonly description: string | null;
  /** Flat topic list when subtopics are not nested. */
  readonly topics: readonly string[];
  /** Structured topics with subtopics preserving original owner syllabus hierarchy. */
  readonly topicGroups: readonly CourseSyllabusTopicGroup[];
  readonly practicalFocus: string | null;
  readonly practicalTraining: readonly string[];
  readonly projectsAndAssignments: readonly string[];
  readonly aiIntegration: readonly string[];
  readonly learningOutcomes: readonly string[];
  readonly durationNote: string | null;
}

export interface ClassroomFeeOption {
  /** Whether optional classroom training is available for this course (`null` until verified). */
  readonly available: boolean | null;
  /** Classroom training is always strictly optional and never auto-bundled with the online fee. */
  readonly strictlyOptional: true;
  readonly campusLocation: string | null;
  /** Classroom training duration in months (distinct from `installmentCount`). */
  readonly durationMonths: number | null;
  readonly installmentAmountInr: InrAmount | null;
  /** Number of classroom fee installments (distinct from `durationMonths`). */
  readonly installmentCount: number | null;
  readonly totalClassroomFeeInr: InrAmount | null;
  /** Informational sum of Online Course Fee + Optional Classroom Total when a learner opts for both. */
  readonly combinedTotalInr: InrAmount | null;
  readonly paymentTermsNote: string | null;
}

export interface DigitalAccessTerms {
  /** Total digital access validity in months (distinct from academic duration). */
  readonly totalAccessMonths: number | null;
  /** Additional digital access months beyond academic duration, when applicable. */
  readonly additionalAccessMonths: number | null;
  readonly accessPlatform: string | null;
  readonly androidAppAvailable: boolean | null;
  readonly webAccessAvailable: boolean | null;
  readonly accessSummaryNote: string | null;
}

export interface StudyMaterialPolicyMeta {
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
}

export interface LearningPackageDetails {
  readonly learningMethodology: readonly string[];
  readonly practicalLearningStructure: string | null;
  readonly recordedVideos: boolean | string | null;
  readonly ebooksReadOnly: boolean | string | null;
  readonly pptsReadOnly: boolean | string | null;
  readonly assignments: boolean | string | null;
  readonly assessments: string | null;
  readonly practicalExercises: string | null;
  readonly finalPracticalExamination: string | null;
  /** Explicit certification conditions that learners must satisfy (never unconditional). */
  readonly certificationRequirements: readonly string[];
  readonly certificateEligibility: string | null;
  readonly studyMaterialPolicy: StudyMaterialPolicyMeta;
}

/**
 * Course-specific verified policies.
 * Every field remains `null` unless explicitly supplied by an authoritative owner source
 * for that specific course (never backfilled with generic invented policies).
 */
export interface CourseSpecificPolicies {
  readonly digitalAccessValidityPolicy: string | null;
  readonly additionalAccessPolicy: string | null;
  readonly classroomTrainingConditions: string | null;
  readonly supportAndDoubtClearing: string | null;
  readonly assessmentAndCertificationConditions: string | null;
  readonly refundOrCancellationPolicy: string | null;
}

export interface CourseVerificationMeta {
  readonly syllabusSourceStatus: VerificationStatus;
  readonly feeVerificationStatus: VerificationStatus;
  readonly durationVerificationStatus: VerificationStatus;
  readonly contentApprovalStatus: VerificationStatus;
  readonly publicationStatus: PublicationStatus;
  /** Authoritative owner source reference when verified/ingested (`null` while pending). */
  readonly sourceReference: string | null;
  readonly lastUpdated: string;
}

export interface CourseMasterAcademicStructure {
  /** Academic training duration in months (kept strictly separate from digital access validity). */
  readonly durationMonths: number | null;
  readonly durationLabel: string | null;
  readonly moduleCount: number | null;
  readonly modules: readonly CourseModuleDetail[];
  readonly practicalTraining: readonly string[];
  readonly projects: readonly string[];
  readonly aiIntegrationSummary: readonly string[];
  readonly finalCapstone: string | null;
  readonly learningOutcomes: readonly string[];
}

export interface CourseMasterCommercialInfo {
  readonly onlineCourseFeeInr: InrAmount | null;
  readonly optionalClassroom: ClassroomFeeOption | null;
  readonly paymentTerms: string | null;
}

export interface CourseMasterCareerInfo {
  readonly targetAudience: readonly string[];
  readonly eligibility: string | null;
  readonly potentialCareerRoles: readonly string[];
  readonly careerPreparation: readonly string[];
  readonly placementDisclaimer: string | null;
}

export interface CourseMasterFaqItem {
  readonly question: string;
  readonly answer: string;
}

export interface CourseMasterSeoMeta {
  readonly title: string | null;
  readonly description: string | null;
}

export interface CourseMasterRecord {
  /** Deterministic internal registry identifier (never presented as an official EDU-OS course code). */
  readonly id: string;
  /** Reserved for future approved EMPOWER EDU-OS integration (`null` until integrated). */
  readonly eduOsCourseId: string | null;
  /** Official Empower Educare course code (`null` until owner-confirmed). */
  readonly code: string | null;
  /** Official catalogue order (1–20). */
  readonly catalogOrder: number;
  /** Exact owner-supplied course name preserving spelling and capitalization. */
  readonly name: string;
  readonly fullForm: string | null;
  /** Canonical URL slug preserving all 11 existing slugs and clean slugs for the 9 new courses. */
  readonly slug: string;
  /** Explicit legacy slug aliases only (empty unless a genuine alias is established). */
  readonly legacySlugs: readonly string[];
  /** Approved category assignment (`null` pending owner confirmation). */
  readonly category: CourseMasterCategory | null;
  readonly level: CourseMasterLevel | null;
  /** `true` only when explicitly established by verified owner data/name; otherwise `null`. */
  readonly aiPowered: boolean | null;
  readonly tagline: string | null;
  readonly shortDescription: string | null;
  readonly fullDescription: string | null;
  /** Admin-controlled storefront badge toggles & public Free Preview sample content. */
  readonly hasFreePreview?: boolean;
  readonly hasEbooksPdfs?: boolean;
  readonly hasRecordedVideos?: boolean;
  readonly freePreviewTitle?: string | null;
  readonly freePreviewContent?: string | null;
  /** Optional official Course Banner / Poster image URL (`https://...` or `/images/...`). */
  readonly bannerImageUrl?: string | null;
  /** Optional official YouTube course overview URL (synced with promoVideoUrl / youtubePreviewUrl). */
  readonly overviewYoutubeUrl?: string | null;
  /** Optional official YouTube course overview / promo video URL (rendered with youtube-nocookie.com only when valid). */
  readonly promoVideoUrl?: string | null;
  /** Legacy alias for official YouTube course overview URL (rendered with youtube-nocookie.com only when valid). */
  readonly youtubePreviewUrl?: string | null;
  /** Optional official YouTube Student Learning & App Guide video URL (synced with studentGuideVideoUrl). */
  readonly studentGuideYoutubeUrl?: string | null;
  /** Optional official YouTube Student Learning & App Guide video URL. */
  readonly studentGuideVideoUrl?: string | null;
  /** Remains `false` unless explicitly designated by owner-approved featured list. */
  readonly featured: boolean;

  readonly academic: CourseMasterAcademicStructure;
  readonly commercial: CourseMasterCommercialInfo;
  readonly digitalAccess: DigitalAccessTerms;
  readonly learningPackage: LearningPackageDetails;
  readonly policies: CourseSpecificPolicies;
  readonly career: CourseMasterCareerInfo;
  readonly faqs: readonly CourseMasterFaqItem[];
  readonly seo: CourseMasterSeoMeta;
  readonly verification: CourseVerificationMeta;
}

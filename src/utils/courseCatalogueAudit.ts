import {
  COURSE_MASTER_LIST,
  LEGACY_COURSE_SLUG_ALIASES,
} from '../data/courseMaster';
import {
  formatClassroomSummary,
  formatDuration,
  formatInr,
  getPublicCourseBySlug,
  hasVerifiedCommercialInfo,
  hasVerifiedDuration,
  hasVerifiedModuleOutline,
} from '../services/courseService';
import type { CourseMasterRecord } from '../types/courseMaster';

export interface CourseCatalogueAuditRow {
  readonly id: string;
  readonly catalogOrder: number;
  readonly slug: string;
  readonly name: string;
  readonly durationLabel: string;
  readonly onlineAccessLabel: string;
  readonly onlineFeeLabel: string;
  readonly optionalClassroomLabel: string;
  readonly modulesCount: number;
  readonly hasModuleDetails: boolean;
  readonly outcomesCount: number;
  readonly hasAssessmentTerms: boolean;
  readonly hasCertificationTerms: boolean;
  readonly verificationStatus: CourseMasterRecord['verification']['contentApprovalStatus'];
  readonly publicationStatus: CourseMasterRecord['verification']['publicationStatus'];
  readonly issues: readonly string[];
}

export interface CourseCatalogueAuditSummary {
  readonly totalCourses: number;
  readonly expectedCourseCount: 20;
  readonly allIdsValid: boolean;
  readonly allSlugsUnique: boolean;
  readonly allLegacyAliasesResolve: boolean;
  readonly verifiedCommercialCount: number;
  readonly verifiedDurationCount: number;
  readonly verifiedModulesCount: number;
  readonly feeSeparationCompliantCount: number;
  readonly zeroNsdcViolations: boolean;
  readonly totalIssuesCount: number;
  readonly rows: readonly CourseCatalogueAuditRow[];
}

/**
 * Pure, read-only verification auditor across the 20-course Central Course Master.
 * Never invents fees, durations, syllabi, or official claims — strictly reports
 * verified owner-supplied values vs honest null / "Not yet announced" states.
 */
export function auditTwentyCourseCatalogue(
  courses: readonly CourseMasterRecord[] = COURSE_MASTER_LIST
): CourseCatalogueAuditSummary {
  const seenSlugs = new Set<string>();
  let allIdsValid = courses.length === 20;
  let allSlugsUnique = true;
  let verifiedCommercialCount = 0;
  let verifiedDurationCount = 0;
  let verifiedModulesCount = 0;
  let feeSeparationCompliantCount = 0;
  let zeroNsdcViolations = true;

  const rows: CourseCatalogueAuditRow[] = courses.map((course, idx) => {
    const issues: string[] = [];
    const expectedOrder = idx + 1;
    const expectedId = `EE-MASTER-${String(expectedOrder).padStart(2, '0')}`;

    if (course.id !== expectedId || course.catalogOrder !== expectedOrder) {
      allIdsValid = false;
      issues.push(`Expected ${expectedId} (#${expectedOrder}), got ${course.id} (#${course.catalogOrder})`);
    }

    if (!course.slug || seenSlugs.has(course.slug)) {
      allSlugsUnique = false;
      issues.push(`Duplicate or empty slug: ${course.slug}`);
    }
    seenSlugs.add(course.slug);

    if (/\bnsdc\b/i.test(JSON.stringify(course))) {
      zeroNsdcViolations = false;
      issues.push('Contains prohibited NSDC reference');
    }

    const commercialOk = hasVerifiedCommercialInfo(course);
    const durationOk = hasVerifiedDuration(course);
    const modulesOk = hasVerifiedModuleOutline(course);

    if (commercialOk) verifiedCommercialCount += 1;
    if (durationOk) verifiedDurationCount += 1;
    if (modulesOk) verifiedModulesCount += 1;

    if (
      course.academic.moduleCount !== null &&
      course.academic.moduleCount !== course.academic.modules.length
    ) {
      issues.push(
        `moduleCount (${course.academic.moduleCount}) does not match modules.length (${course.academic.modules.length})`
      );
    }

    // Verify strict Online vs Optional Classroom fee separation & math
    const cls = course.commercial.optionalClassroom;
    let feeSeparated = true;
    if (cls && cls.available) {
      if (
        cls.installmentAmountInr !== null &&
        cls.installmentCount !== null &&
        cls.totalClassroomFeeInr !== null &&
        cls.installmentAmountInr * cls.installmentCount !==
          cls.totalClassroomFeeInr
      ) {
        feeSeparated = false;
        issues.push('Classroom installment total mismatch');
      }
      if (
        cls.combinedTotalInr !== null &&
        course.commercial.onlineCourseFeeInr !== null &&
        cls.totalClassroomFeeInr !== null &&
        course.commercial.onlineCourseFeeInr + cls.totalClassroomFeeInr !==
          cls.combinedTotalInr
      ) {
        feeSeparated = false;
        issues.push('Combined total does not equal Online + Optional Classroom fee');
      }
    }
    if (feeSeparated) feeSeparationCompliantCount += 1;

    // Verify access validity >= academic duration when both numeric
    if (
      course.academic.durationMonths !== null &&
      course.digitalAccess.totalAccessMonths !== null &&
      course.digitalAccess.totalAccessMonths < course.academic.durationMonths
    ) {
      issues.push('Digital access validity is shorter than academic duration');
    }

    const moduleOutcomesCount = course.academic.modules.reduce(
      (sum, m) => sum + m.learningOutcomes.length,
      0
    );
    const totalOutcomesCount =
      course.academic.learningOutcomes.length + moduleOutcomesCount;

    const hasAssessmentTerms = Boolean(
      course.learningPackage.assessments ||
        course.learningPackage.finalPracticalExamination ||
        course.policies.assessmentAndCertificationConditions
    );
    const hasCertificationTerms = Boolean(
      course.learningPackage.certificateEligibility ||
        course.learningPackage.certificationRequirements.length > 0 ||
        course.policies.assessmentAndCertificationConditions
    );

    const hasModuleDetails = course.academic.modules.some(
      (m) => m.topics.length > 0 || m.topicGroups.length > 0
    );

    const onlineFeeLabel =
      commercialOk && course.commercial.onlineCourseFeeInr !== null
        ? formatInr(course.commercial.onlineCourseFeeInr) ?? 'Not yet announced'
        : 'Not yet announced';

    const optionalClassroomLabel =
      cls?.available === false
        ? 'Not Required (Online)'
        : cls?.available === true
          ? formatClassroomSummary(cls) ?? 'Not yet announced'
          : 'Not yet announced';

    const durationLabel =
      course.academic.durationLabel ??
      formatDuration(course.academic.durationMonths) ??
      'Not yet announced';

    const onlineAccessLabel =
      course.academic.durationLabel === '45 Days' &&
      course.digitalAccess.totalAccessMonths === 3
        ? '90 Days (3 Months)'
        : formatDuration(course.digitalAccess.totalAccessMonths) ??
          'Not yet announced';

    return {
      id: course.id,
      catalogOrder: course.catalogOrder,
      slug: course.slug,
      name: course.name,
      durationLabel,
      onlineAccessLabel,
      onlineFeeLabel,
      optionalClassroomLabel,
      modulesCount: course.academic.modules.length,
      hasModuleDetails,
      outcomesCount: totalOutcomesCount,
      hasAssessmentTerms,
      hasCertificationTerms,
      verificationStatus: course.verification.contentApprovalStatus,
      publicationStatus: course.verification.publicationStatus,
      issues,
    };
  });

  // Verify every legacy alias resolves cleanly to one of the 20 official courses
  const allLegacyAliasesResolve = Object.entries(
    LEGACY_COURSE_SLUG_ALIASES
  ).every(([legacySlug, canonicalSlug]) => {
    const resolved = getPublicCourseBySlug(legacySlug);
    return Boolean(resolved && resolved.slug === canonicalSlug);
  });

  const totalIssuesCount = rows.reduce((sum, r) => sum + r.issues.length, 0);

  return {
    totalCourses: courses.length,
    expectedCourseCount: 20,
    allIdsValid,
    allSlugsUnique,
    allLegacyAliasesResolve,
    verifiedCommercialCount,
    verifiedDurationCount,
    verifiedModulesCount,
    feeSeparationCompliantCount,
    zeroNsdcViolations,
    totalIssuesCount,
    rows,
  };
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import type {
  AuditRepository,
  SanitizedAuditEntry,
} from '../audit/auditService.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  hashSessionToken,
  type AuthRepository,
  type SessionLookupResult,
} from '../auth/session.js';
import { parseEnv, type ServerEnv } from '../config/env.js';
import {
  CourseRepositoryError,
  type AdminCmsPageSummary,
  type AdminCmsPageVersionSummary,
  type AdminCourseCategorySummary,
  type AdminCourseDetail,
  type AdminCourseListItem,
  type AdminCourseVersionDetail,
  type AdminCourseVersionSummary,
  type AdminMediaAssetSummary,
  type AdminPriceHistoryEntry,
  type CourseManagementRepository,
  type CourseOverviewMetrics,
  type ListAdminCoursesFilter,
  type PaginatedResult,
  type PublicCmsPageDto,
  type PublicCourseDto,
  type PublicCourseResolutionResult,
} from '../courses/courseRepository.js';
import {
  EXISTING_STUDENT_PROTECTION_NOTE,
  OFFICIAL_20_COURSES_SEED,
  OFFICIAL_CMS_PAGES_SEED,
  STANDARD_STUDY_MATERIAL_POLICY,
} from '../courses/officialCourseSeedData.js';
import {
  sanitizePlainText,
  validateSafePublicUrlOrPath,
} from '../courses/sanitization.js';
import { createMediaStorageProvider } from '../courses/storageProvider.js';
import type { DatabaseClient } from '../db/client.js';
import type {
  CmsPageContent,
  CmsPageStatus,
  CourseStructuredContent,
} from '../db/schema/courses.js';

const ADMIN_ORIGIN = 'https://admin.empowereducare.example';
const TEST_MFA_KEY_HEX =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const TEST_ENV: ServerEnv = parseEnv({
  NODE_ENV: 'test',
  APP_ENV: 'local',
  API_PORT: '4000',
  API_HOST: '127.0.0.1',
  LOG_LEVEL: 'silent',
  CORS_ADMIN_ORIGIN: ADMIN_ORIGIN,
  CORS_PUBLIC_ORIGIN: 'https://public.empowereducare.example',
  FIREBASE_PROJECT_ID: 'empower-educare-test',
  MFA_ENCRYPTION_KEY: TEST_MFA_KEY_HEX,
  AUTH_RATE_LIMIT_MAX: '50',
  MFA_RATE_LIMIT_MAX: '20',
  ADMIN_MUTATION_RATE_LIMIT_MAX: '100',
  AUDIT_LOG_CAPTURE_IP: 'false',
  TRUST_PROXY: 'false',
});

function createHealthyDbStub(): DatabaseClient {
  return {
    pool: {} as DatabaseClient['pool'],
    db: {} as DatabaseClient['db'],
    async checkHealth() {
      return { ok: true, latencyMs: 1 };
    },
    async withTransaction(fn) {
      return fn(
        {} as Parameters<Parameters<DatabaseClient['withTransaction']>[0]>[0]
      );
    },
    async close() {
      return undefined;
    },
  };
}

class InMemoryAuditRepo implements AuditRepository {
  readonly entries: Array<SanitizedAuditEntry & { readonly id: string }> = [];

  async insert(entry: SanitizedAuditEntry): Promise<{ readonly id: string }> {
    const id = crypto.randomUUID();
    this.entries.push({ ...entry, id });
    return { id };
  }
}

class InMemoryAuthRepo implements AuthRepository {
  private readonly sessions = new Map<string, SessionLookupResult>();

  seedSession(params: {
    readonly userId: string;
    readonly email: string;
    readonly roles: readonly string[];
    readonly permissions: readonly string[];
  }): { readonly rawToken: string } {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(rawToken);
    const now = new Date('2026-11-24T09:00:00.000Z');
    const record: SessionLookupResult = {
      session: {
        id: crypto.randomUUID(),
        adminUserId: params.userId,
        tokenHash,
        state: 'active',
        createdAt: now,
        lastActivityAt: now,
        idleExpiresAt: new Date(now.getTime() + 60 * 60 * 1000),
        absoluteExpiresAt: new Date(now.getTime() + 12 * 60 * 60 * 1000),
        mfaVerifiedAt: now,
        revokedAt: null,
        revokedReason: null,
        userAgentSummary: 'Vitest',
      },
      userWithAuth: {
        user: {
          id: params.userId,
          firebaseUid: `fb-${params.userId}`,
          email: params.email,
          displayName: params.email,
          status: 'active',
          isInitialOwnerBootstrap: false,
          mfaEnrolled: true,
          mfaEnrolledAt: now,
          mfaSecretEncrypted: null,
          mfaPendingSecretEncrypted: null,
          mfaRecoveryCodeHashes: [],
          mfaLastTotpStep: null,
          lastLoginAt: now,
          createdAt: now,
          updatedAt: now,
        },
        roles: [...params.roles],
        permissions: [...params.permissions],
      },
    };
    this.sessions.set(tokenHash, record);
    return { rawToken };
  }

  async findAdminByFirebaseUid() {
    return null;
  }
  async findAdminById() {
    return null;
  }
  async findSessionByTokenHash(tokenHash: string) {
    return this.sessions.get(tokenHash) ?? null;
  }
  async createSession(): Promise<never> {
    throw new Error('Not needed');
  }
  async touchSession() {
    return undefined;
  }
  async revokeSession() {
    return undefined;
  }
  async revokeAllUserSessions() {
    return undefined;
  }
  async rotateSession(): Promise<never> {
    throw new Error('Not needed');
  }
  async recordSuccessfulLogin() {
    return undefined;
  }
  async savePendingMfaSecret() {
    return undefined;
  }
  async activateMfaEnrollment() {
    return undefined;
  }
  async updateRecoveryCodeHashes() {
    return undefined;
  }
}

class InMemoryCourseRepository implements CourseManagementRepository {
  readonly categories = new Map<string, AdminCourseCategorySummary>();
  readonly courses = new Map<string, AdminCourseDetail>();
  readonly slugAliases = new Map<string, string>();
  readonly priceHistory = new Map<string, AdminPriceHistoryEntry[]>();
  readonly versions = new Map<string, AdminCourseVersionDetail[]>();
  readonly media = new Map<string, AdminMediaAssetSummary>();
  readonly cmsPages = new Map<string, AdminCmsPageSummary>();
  readonly cmsVersions = new Map<string, AdminCmsPageVersionSummary[]>();

  constructor() {
    const nowIso = '2026-11-24T09:00:00.000Z';
    for (const seed of OFFICIAL_20_COURSES_SEED) {
      const id = crypto.randomUUID();
      const published = seed.status === 'published';
      const detail: AdminCourseDetail = {
        id,
        courseCode: seed.courseCode,
        eduOsCourseId: seed.content.eduOsCourseId,
        slug: seed.slug,
        legacySlugs: [...seed.content.legacySlugs],
        slugAliases: [...seed.content.legacySlugs],
        name: seed.name,
        fullForm: seed.content.fullForm,
        courseType: seed.content.courseType,
        categoryId: seed.content.categoryId,
        categoryLabel: seed.content.categoryLabel,
        level: seed.content.level,
        aiPowered: seed.content.aiPowered,
        featured: seed.content.featured,
        displayOrder: seed.content.displayOrder,
        status: seed.status,
        contentCompleteness: seed.contentCompleteness,
        pricingType: seed.content.commercial.pricingType,
        onlineCourseFeeInr: seed.content.commercial.onlineCourseFeeInr,
        optionalClassroomTotalInr:
          seed.content.commercial.optionalClassroom?.totalClassroomFeeInr ?? null,
        durationMonths: seed.content.academic.durationMonths,
        moduleCount: seed.content.academic.moduleCount,
        draftVersionNumber: 1,
        publishedVersionNumber: published ? 1 : null,
        hasUnpublishedDraftChanges: false,
        lockVersion: 1,
        draftData: structuredClone(seed.content),
        publishedData: published ? structuredClone(seed.content) : null,
        publishedAt: published ? nowIso : null,
        archivedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.courses.set(id, detail);
      this.versions.set(id, [
        {
          id: crypto.randomUUID(),
          courseId: id,
          versionNumber: 1,
          status: seed.status,
          changeSummary: 'Initial seed snapshot',
          createdByUserId: null,
          createdByEmail: null,
          createdAt: nowIso,
          publishedAt: published ? nowIso : null,
          snapshot: structuredClone(seed.content),
        },
      ]);
      this.priceHistory.set(id, []);
    }

    for (const pageSeed of OFFICIAL_CMS_PAGES_SEED) {
      const id = crypto.randomUUID();
      const page: AdminCmsPageSummary = {
        id,
        slug: pageSeed.slug,
        title: pageSeed.title,
        status: 'published',
        publishedVersionNumber: 1,
        lockVersion: 1,
        publishedAt: nowIso,
        updatedAt: nowIso,
        draftContent: structuredClone(pageSeed.content),
        publishedContent: structuredClone(pageSeed.content),
      };
      this.cmsPages.set(id, page);
      this.cmsVersions.set(id, [
        {
          id: crypto.randomUUID(),
          pageId: id,
          versionNumber: 1,
          status: 'published',
          changeSummary: 'Initial CMS seed',
          contentSnapshot: structuredClone(pageSeed.content),
          createdByUserId: null,
          createdAt: nowIso,
          publishedAt: nowIso,
        },
      ]);
    }
  }

  async getOverviewMetrics(): Promise<CourseOverviewMetrics> {
    const all = Array.from(this.courses.values());
    const cmsAll = Array.from(this.cmsPages.values());
    return {
      totalCourses: all.length,
      publishedCourses: all.filter((c) => c.status === 'published').length,
      draftCourses: all.filter((c) => c.status === 'draft').length,
      unpublishedCourses: all.filter((c) => c.status === 'unpublished').length,
      archivedCourses: all.filter((c) => c.status === 'archived').length,
      discontinuedCourses: all.filter((c) => c.status === 'discontinued').length,
      verifiedCourses: all.filter(
        (c) => c.contentCompleteness === 'owner_verified'
      ).length,
      incompleteCourses: all.filter(
        (c) => c.contentCompleteness !== 'owner_verified'
      ).length,
      categoriesCount: this.categories.size,
      mediaAssetsCount: this.media.size,
      cmsPagesTotal: cmsAll.length,
      cmsPagesPublished: cmsAll.filter((p) => p.status === 'published').length,
    };
  }

  async listCourses(
    filter: ListAdminCoursesFilter
  ): Promise<PaginatedResult<AdminCourseListItem>> {
    let list = Array.from(this.courses.values());
    if (filter.status) list = list.filter((c) => c.status === filter.status);
    if (filter.search) {
      const q = filter.search.toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.courseCode.toLowerCase().includes(q) ||
          c.slug.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => a.displayOrder - b.displayOrder);
    const total = list.length;
    const start = (filter.page - 1) * filter.pageSize;
    const items = list.slice(start, start + filter.pageSize);
    return {
      items,
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / filter.pageSize)),
    };
  }

  async getCourseById(courseId: string): Promise<AdminCourseDetail | null> {
    return this.courses.get(courseId) ?? null;
  }

  async createCourse(
    params: Parameters<CourseManagementRepository['createCourse']>[0]
  ): Promise<AdminCourseDetail> {
    for (const c of this.courses.values()) {
      if (c.slug === params.slug || c.courseCode === params.courseCode) {
        throw new CourseRepositoryError(
          'COURSE_CONFLICT',
          'Course code or slug already exists.',
          409
        );
      }
    }
    const id = crypto.randomUUID();
    const nowIso = params.now.toISOString();
    const draftData: CourseStructuredContent = {
      courseCode: params.courseCode,
      eduOsCourseId: null,
      internalCode: null,
      name: params.name,
      fullForm: params.fullForm,
      slug: params.slug,
      legacySlugs: [],
      courseType: params.courseType,
      categoryId: params.categoryId,
      categoryLabel: null,
      level: params.level,
      aiPowered: params.aiPowered,
      featured: params.featured,
      displayOrder: params.displayOrder,
      tagline: params.tagline,
      shortDescription: params.shortDescription,
      fullDescription: params.fullDescription,
      highlights: [],
      academic: {
        durationMonths: null,
        durationLabel: null,
        moduleCount: null,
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
        existingStudentProtectionNote: EXISTING_STUDENT_PROTECTION_NOTE,
        optionalClassroom: null,
        paymentTerms: null,
      },
      digitalAccess: {
        totalAccessMonths: null,
        additionalAccessMonths: null,
        accessPlatform: null,
        androidAppAvailable: null,
        webAccessAvailable: null,
        accessSummaryNote: null,
      },
      learningPackage: {
        learningMethodology: [],
        practicalLearningStructure: null,
        recordedVideos: null,
        ebooksReadOnly: null,
        pptsReadOnly: null,
        assignments: null,
        assessments: null,
        practicalExercises: null,
        finalPracticalExamination: null,
        certificationRequirements: [],
        certificateEligibility: null,
        studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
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
        promoVideoUrl: null,
      },
      seo: {
        title: null,
        description: null,
        canonicalUrl: null,
        ogImageUrl: null,
      },
      verification: {
        syllabusSourceStatus: 'pending_owner_input',
        feeVerificationStatus: 'pending_owner_input',
        durationVerificationStatus: 'pending_owner_input',
        contentApprovalStatus: 'pending_owner_input',
        publicationMode: 'draft_hidden',
        sourceReference: null,
        lastUpdated: nowIso,
      },
    };
    const detail: AdminCourseDetail = {
      id,
      courseCode: params.courseCode,
      eduOsCourseId: null,
      slug: params.slug,
      legacySlugs: [],
      slugAliases: [],
      name: params.name,
      fullForm: params.fullForm,
      courseType: params.courseType,
      categoryId: params.categoryId,
      categoryLabel: null,
      level: params.level,
      aiPowered: params.aiPowered,
      featured: params.featured,
      displayOrder: params.displayOrder,
      status: 'draft',
      contentCompleteness: 'pending_owner_input',
      pricingType: 'enquiry_only',
      onlineCourseFeeInr: null,
      optionalClassroomTotalInr: null,
      durationMonths: null,
      moduleCount: null,
      draftVersionNumber: 1,
      publishedVersionNumber: null,
      hasUnpublishedDraftChanges: true,
      lockVersion: 1,
      draftData,
      publishedData: null,
      publishedAt: null,
      archivedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.courses.set(id, detail);
    this.priceHistory.set(id, []);
    this.versions.set(id, [
      {
        id: crypto.randomUUID(),
        courseId: id,
        versionNumber: 1,
        status: 'draft',
        changeSummary: 'Created new draft course',
        createdByUserId: params.actorUserId,
        createdByEmail: null,
        createdAt: nowIso,
        publishedAt: null,
        snapshot: structuredClone(draftData),
      },
    ]);
    await params.onAudit?.(detail, undefined);
    return detail;
  }

  async updateCourseDraft(
    params: Parameters<CourseManagementRepository['updateCourseDraft']>[0]
  ): Promise<AdminCourseDetail> {
    const existing = this.courses.get(params.courseId);
    if (!existing) {
      throw new CourseRepositoryError('COURSE_NOT_FOUND', 'Course not found.', 404);
    }
    if (
      params.expectedLockVersion !== undefined &&
      existing.lockVersion !== params.expectedLockVersion
    ) {
      throw new CourseRepositoryError(
        'LOCK_CONFLICT',
        'Course was modified by another administrator.',
        409
      );
    }
    const slugChanged =
      params.patch.slug !== undefined && params.patch.slug !== existing.slug;
    const nextAliases = [...existing.slugAliases];
    if (slugChanged && existing.publishedAt !== null) {
      this.slugAliases.set(existing.slug, existing.id);
      if (!nextAliases.includes(existing.slug)) nextAliases.push(existing.slug);
    }

    const nextDraft: CourseStructuredContent = {
      ...existing.draftData,
      name: params.patch.name ?? existing.draftData.name,
      slug: params.patch.slug ?? existing.draftData.slug,
      tagline:
        params.patch.tagline !== undefined
          ? params.patch.tagline
          : existing.draftData.tagline,
      shortDescription:
        params.patch.shortDescription !== undefined
          ? params.patch.shortDescription
          : existing.draftData.shortDescription,
      fullDescription:
        params.patch.fullDescription !== undefined
          ? params.patch.fullDescription
          : existing.draftData.fullDescription,
      hasFreePreview:
        params.patch.hasFreePreview !== undefined
          ? params.patch.hasFreePreview
          : existing.draftData.hasFreePreview,
      hasEbooksPdfs:
        params.patch.hasEbooksPdfs !== undefined
          ? params.patch.hasEbooksPdfs
          : existing.draftData.hasEbooksPdfs,
      hasRecordedVideos:
        params.patch.hasRecordedVideos !== undefined
          ? params.patch.hasRecordedVideos
          : existing.draftData.hasRecordedVideos,
      freePreviewTitle:
        params.patch.freePreviewTitle !== undefined
          ? params.patch.freePreviewTitle
          : existing.draftData.freePreviewTitle,
      freePreviewContent:
        params.patch.freePreviewContent !== undefined
          ? params.patch.freePreviewContent
          : existing.draftData.freePreviewContent,
      bannerImageUrl:
        params.patch.bannerImageUrl !== undefined
          ? params.patch.bannerImageUrl
          : existing.draftData.bannerImageUrl,
      overviewYoutubeUrl:
        params.patch.overviewYoutubeUrl !== undefined
          ? params.patch.overviewYoutubeUrl
          : existing.draftData.overviewYoutubeUrl,
      studentGuideYoutubeUrl:
        params.patch.studentGuideYoutubeUrl !== undefined
          ? params.patch.studentGuideYoutubeUrl
          : existing.draftData.studentGuideYoutubeUrl,
    };
    const nextVersion = existing.draftVersionNumber + 1;
    const nowIso = params.now.toISOString();
    const updated: AdminCourseDetail = {
      ...existing,
      name: nextDraft.name,
      slug: nextDraft.slug,
      slugAliases: nextAliases,
      draftData: nextDraft,
      draftVersionNumber: nextVersion,
      hasUnpublishedDraftChanges: true,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
    };
    this.courses.set(existing.id, updated);
    this.versions.get(existing.id)?.unshift({
      id: crypto.randomUUID(),
      courseId: existing.id,
      versionNumber: nextVersion,
      status: updated.status,
      changeSummary: params.changeSummary,
      createdByUserId: params.actorUserId,
      createdByEmail: null,
      createdAt: nowIso,
      publishedAt: null,
      snapshot: structuredClone(nextDraft),
    });
    await params.onAudit?.(updated, { slugChanged }, undefined);
    return updated;
  }

  async duplicateCourse(
    params: Parameters<CourseManagementRepository['duplicateCourse']>[0]
  ): Promise<AdminCourseDetail> {
    const src = this.courses.get(params.sourceCourseId);
    if (!src) {
      throw new CourseRepositoryError(
        'COURSE_NOT_FOUND',
        'Source course not found.',
        404
      );
    }
    return this.createCourse({
      courseCode: params.newCourseCode,
      name: params.newName,
      fullForm: src.fullForm,
      slug: params.newSlug,
      courseType: src.courseType,
      categoryId: src.categoryId,
      level: src.level,
      aiPowered: src.aiPowered,
      featured: false,
      displayOrder: this.courses.size + 1,
      tagline: src.draftData.tagline,
      shortDescription: src.draftData.shortDescription,
      fullDescription: src.draftData.fullDescription,
      actorUserId: params.actorUserId,
      now: params.now,
      onAudit: params.onAudit,
    });
  }

  async publishCourse(
    params: Parameters<CourseManagementRepository['publishCourse']>[0]
  ): Promise<AdminCourseDetail> {
    const existing = this.courses.get(params.courseId);
    if (!existing) {
      throw new CourseRepositoryError('COURSE_NOT_FOUND', 'Course not found.', 404);
    }
    const prevStatus = existing.status;
    const nowIso = params.now.toISOString();
    const publishedSnapshot: CourseStructuredContent = {
      ...structuredClone(existing.draftData),
      verification: {
        ...existing.draftData.verification,
        publicationMode:
          existing.contentCompleteness === 'owner_verified'
            ? 'published_full'
            : 'published_catalogue_only',
        lastUpdated: nowIso,
      },
    };
    const nextVersion = existing.draftVersionNumber + 1;
    const updated: AdminCourseDetail = {
      ...existing,
      status: 'published',
      draftData: publishedSnapshot,
      publishedData: structuredClone(publishedSnapshot),
      draftVersionNumber: nextVersion,
      publishedVersionNumber: nextVersion,
      hasUnpublishedDraftChanges: false,
      lockVersion: existing.lockVersion + 1,
      publishedAt: nowIso,
      updatedAt: nowIso,
    };
    this.courses.set(existing.id, updated);
    this.versions.get(existing.id)?.unshift({
      id: crypto.randomUUID(),
      courseId: existing.id,
      versionNumber: nextVersion,
      status: 'published',
      changeSummary: params.changeSummary,
      createdByUserId: params.actorUserId,
      createdByEmail: null,
      createdAt: nowIso,
      publishedAt: nowIso,
      snapshot: structuredClone(publishedSnapshot),
    });
    await params.onAudit?.(updated, prevStatus, undefined);
    return updated;
  }

  async unpublishCourse(
    params: Parameters<CourseManagementRepository['unpublishCourse']>[0]
  ): Promise<AdminCourseDetail> {
    const existing = this.courses.get(params.courseId);
    if (!existing) {
      throw new CourseRepositoryError('COURSE_NOT_FOUND', 'Course not found.', 404);
    }
    const prevStatus = existing.status;
    const updated: AdminCourseDetail = {
      ...existing,
      status: 'unpublished',
      lockVersion: existing.lockVersion + 1,
      updatedAt: params.now.toISOString(),
    };
    this.courses.set(existing.id, updated);
    await params.onAudit?.(updated, prevStatus, undefined);
    return updated;
  }

  async archiveCourse(
    params: Parameters<CourseManagementRepository['archiveCourse']>[0]
  ): Promise<AdminCourseDetail> {
    const existing = this.courses.get(params.courseId);
    if (!existing) {
      throw new CourseRepositoryError('COURSE_NOT_FOUND', 'Course not found.', 404);
    }
    const prevStatus = existing.status;
    const nowIso = params.now.toISOString();
    const updated: AdminCourseDetail = {
      ...existing,
      status: params.nextStatus,
      archivedAt: nowIso,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
    };
    this.courses.set(existing.id, updated);
    await params.onAudit?.(updated, prevStatus, undefined);
    return updated;
  }

  async updateCoursePricing(
    params: Parameters<CourseManagementRepository['updateCoursePricing']>[0]
  ) {
    const existing = this.courses.get(params.courseId);
    if (!existing) {
      throw new CourseRepositoryError('COURSE_NOT_FOUND', 'Course not found.', 404);
    }
    const nowIso = params.now.toISOString();
    const prevOnline = existing.draftData.commercial.onlineCourseFeeInr;
    const prevClassroom =
      existing.draftData.commercial.optionalClassroom?.totalClassroomFeeInr ??
      null;

    const entry: AdminPriceHistoryEntry = {
      id: crypto.randomUUID(),
      courseId: existing.id,
      pricingType: params.pricingType,
      currency: 'INR',
      previousOnlineFeeInr: prevOnline,
      newOnlineFeeInr: params.onlineCourseFeeInr,
      previousClassroomFeeInr: prevClassroom,
      newClassroomFeeInr: params.optionalClassroom?.totalClassroomFeeInr ?? null,
      previousPromotionalFeeInr: existing.draftData.commercial.promotionalFeeInr,
      newPromotionalFeeInr: params.promotionalFeeInr,
      previousListFeeInr: existing.draftData.commercial.listFeeInr,
      newListFeeInr: params.listFeeInr,
      discountLabel: params.discountLabel,
      discountValidFrom: params.discountValidFrom,
      discountValidUntil: params.discountValidUntil,
      effectiveAt: nowIso,
      reason: params.reason,
      isPublishedSnapshot: false,
      changedByUserId: params.actorUserId,
      changedByEmail: null,
      createdAt: nowIso,
    };
    this.priceHistory.get(existing.id)?.unshift(entry);

    const nextDraft: CourseStructuredContent = {
      ...existing.draftData,
      commercial: {
        ...existing.draftData.commercial,
        pricingType: params.pricingType,
        onlineCourseFeeInr: params.onlineCourseFeeInr,
        listFeeInr: params.listFeeInr,
        promotionalFeeInr: params.promotionalFeeInr,
        discountLabel: params.discountLabel,
        discountValidFrom: params.discountValidFrom,
        discountValidUntil: params.discountValidUntil,
        effectiveFrom: params.effectiveFrom,
        installmentNote: params.installmentNote,
        paymentTerms: params.paymentTerms,
        optionalClassroom: params.optionalClassroom,
      },
    };
    const updated: AdminCourseDetail = {
      ...existing,
      pricingType: params.pricingType,
      onlineCourseFeeInr: params.onlineCourseFeeInr,
      optionalClassroomTotalInr:
        params.optionalClassroom?.totalClassroomFeeInr ?? null,
      draftData: nextDraft,
      draftVersionNumber: existing.draftVersionNumber + 1,
      hasUnpublishedDraftChanges: true,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
    };
    this.courses.set(existing.id, updated);
    await params.onAudit?.(updated, entry, undefined);
    return { course: updated, priceHistoryEntry: entry };
  }

  async listCoursePriceHistory(courseId: string) {
    return this.priceHistory.get(courseId) ?? [];
  }

  async updateCourseSyllabus(
    params: Parameters<CourseManagementRepository['updateCourseSyllabus']>[0]
  ) {
    const existing = this.courses.get(params.courseId);
    if (!existing) {
      throw new CourseRepositoryError('COURSE_NOT_FOUND', 'Course not found.', 404);
    }
    const nowIso = params.now.toISOString();
    const nextDraft: CourseStructuredContent = {
      ...existing.draftData,
      academic: {
        ...existing.draftData.academic,
        durationMonths:
          params.durationMonths !== undefined
            ? params.durationMonths
            : existing.draftData.academic.durationMonths,
        durationLabel:
          params.durationLabel !== undefined
            ? params.durationLabel
            : existing.draftData.academic.durationLabel,
        moduleCount: params.modules.length,
        modules: [...params.modules],
        practicalTraining:
          params.practicalTraining ?? existing.draftData.academic.practicalTraining,
        projects: params.projects ?? existing.draftData.academic.projects,
        aiIntegrationSummary:
          params.aiIntegrationSummary ??
          existing.draftData.academic.aiIntegrationSummary,
        finalCapstone:
          params.finalCapstone !== undefined
            ? params.finalCapstone
            : existing.draftData.academic.finalCapstone,
        learningOutcomes:
          params.learningOutcomes ?? existing.draftData.academic.learningOutcomes,
      },
    };
    const nextVer = existing.draftVersionNumber + 1;
    const updated: AdminCourseDetail = {
      ...existing,
      moduleCount: params.modules.length,
      draftData: nextDraft,
      draftVersionNumber: nextVer,
      hasUnpublishedDraftChanges: true,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
    };
    this.courses.set(existing.id, updated);
    this.versions.get(existing.id)?.unshift({
      id: crypto.randomUUID(),
      courseId: existing.id,
      versionNumber: nextVer,
      status: updated.status,
      changeSummary: params.changeSummary,
      createdByUserId: params.actorUserId,
      createdByEmail: null,
      createdAt: nowIso,
      publishedAt: null,
      snapshot: structuredClone(nextDraft),
    });
    await params.onAudit?.(updated, undefined);
    return updated;
  }

  async listCourseVersions(
    courseId: string
  ): Promise<readonly AdminCourseVersionSummary[]> {
    return this.versions.get(courseId) ?? [];
  }

  async getCourseVersionById(courseId: string, versionId: string) {
    return (
      this.versions.get(courseId)?.find((v) => v.id === versionId) ?? null
    );
  }

  async restoreCourseVersion(
    params: Parameters<CourseManagementRepository['restoreCourseVersion']>[0]
  ) {
    const existing = this.courses.get(params.courseId);
    if (!existing) {
      throw new CourseRepositoryError('COURSE_NOT_FOUND', 'Course not found.', 404);
    }
    const target = this.versions
      .get(params.courseId)
      ?.find((v) => v.id === params.versionId);
    if (!target) {
      throw new CourseRepositoryError('VERSION_NOT_FOUND', 'Version not found.', 404);
    }
    const nowIso = params.now.toISOString();
    const nextVer = existing.draftVersionNumber + 1;
    const restoredDraft = structuredClone(target.snapshot);
    const updated: AdminCourseDetail = {
      ...existing,
      name: restoredDraft.name,
      draftData: restoredDraft,
      draftVersionNumber: nextVer,
      hasUnpublishedDraftChanges: true,
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
    };
    this.courses.set(existing.id, updated);
    this.versions.get(existing.id)?.unshift({
      id: crypto.randomUUID(),
      courseId: existing.id,
      versionNumber: nextVer,
      status: updated.status,
      changeSummary: params.changeSummary,
      createdByUserId: params.actorUserId,
      createdByEmail: null,
      createdAt: nowIso,
      publishedAt: null,
      snapshot: structuredClone(restoredDraft),
    });
    await params.onAudit?.(updated, target.versionNumber, undefined);
    return updated;
  }

  async listCategories() {
    return Array.from(this.categories.values());
  }

  async createCategory(
    params: Parameters<CourseManagementRepository['createCategory']>[0]
  ) {
    const id = crypto.randomUUID();
    const nowIso = params.now.toISOString();
    const cat: AdminCourseCategorySummary = {
      id,
      slug: params.slug,
      label: params.label,
      description: params.description,
      displayOrder: params.displayOrder,
      isApproved: params.isApproved,
      courseCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.categories.set(id, cat);
    await params.onAudit?.(cat, undefined);
    return cat;
  }

  async updateCategory(
    params: Parameters<CourseManagementRepository['updateCategory']>[0]
  ) {
    const existing = this.categories.get(params.categoryId);
    if (!existing) {
      throw new CourseRepositoryError('CATEGORY_NOT_FOUND', 'Category not found.', 404);
    }
    const updated: AdminCourseCategorySummary = {
      ...existing,
      ...params.patch,
      updatedAt: params.now.toISOString(),
    };
    this.categories.set(existing.id, updated);
    await params.onAudit?.(updated, undefined);
    return updated;
  }

  async listMediaAssets(filter?: {
    readonly courseId?: string;
    readonly accessClassification?: AdminMediaAssetSummary['accessClassification'];
  }) {
    let items = Array.from(this.media.values());
    if (filter?.courseId) {
      items = items.filter((a) => a.courseId === filter.courseId);
    }
    if (filter?.accessClassification) {
      items = items.filter(
        (a) => a.accessClassification === filter.accessClassification
      );
    }
    return items;
  }

  async getMediaAssetById(mediaId: string) {
    return this.media.get(mediaId) ?? null;
  }

  async createMediaAssetMetadata(
    params: Parameters<CourseManagementRepository['createMediaAssetMetadata']>[0]
  ) {
    if (
      params.accessClassification !== 'public_marketing' &&
      params.publicUrl !== null
    ) {
      throw new CourseRepositoryError(
        'PRIVATE_MEDIA_PUBLIC_URL_FORBIDDEN',
        'Private assets must never have a public URL.',
        400
      );
    }
    const id = crypto.randomUUID();
    const asset: AdminMediaAssetSummary = {
      id,
      courseId: params.courseId,
      moduleNumber: params.moduleNumber,
      assetRole: params.assetRole,
      fileName: params.fileName,
      mimeType: params.mimeType,
      fileSizeBytes: params.fileSizeBytes,
      storageProvider: params.storageProvider,
      storageObjectKey: params.storageObjectKey,
      publicUrl: params.publicUrl,
      accessClassification: params.accessClassification,
      altText: params.altText,
      uploadedByUserId: params.actorUserId,
      createdAt: params.now.toISOString(),
    };
    this.media.set(id, asset);
    await params.onAudit?.(asset, undefined);
    return asset;
  }

  async listCmsPages() {
    return Array.from(this.cmsPages.values());
  }

  async getCmsPageById(pageId: string) {
    return this.cmsPages.get(pageId) ?? null;
  }

  async updateCmsPageDraft(
    params: Parameters<CourseManagementRepository['updateCmsPageDraft']>[0]
  ) {
    const existing = this.cmsPages.get(params.pageId);
    if (!existing) {
      throw new CourseRepositoryError('CMS_PAGE_NOT_FOUND', 'Page not found.', 404);
    }
    const nowIso = params.now.toISOString();
    const updated: AdminCmsPageSummary = {
      ...existing,
      title: params.title,
      draftContent: structuredClone(params.content),
      lockVersion: existing.lockVersion + 1,
      updatedAt: nowIso,
    };
    this.cmsPages.set(existing.id, updated);
    const list = this.cmsVersions.get(existing.id) ?? [];
    list.unshift({
      id: crypto.randomUUID(),
      pageId: existing.id,
      versionNumber: list.length + 1,
      status: updated.status,
      changeSummary: params.changeSummary,
      contentSnapshot: structuredClone(params.content),
      createdByUserId: params.actorUserId,
      createdAt: nowIso,
      publishedAt: null,
    });
    this.cmsVersions.set(existing.id, list);
    await params.onAudit?.(updated, undefined);
    return updated;
  }

  async publishCmsPage(
    params: Parameters<CourseManagementRepository['publishCmsPage']>[0]
  ) {
    const existing = this.cmsPages.get(params.pageId);
    if (!existing) {
      throw new CourseRepositoryError('CMS_PAGE_NOT_FOUND', 'Page not found.', 404);
    }
    const prevStatus: CmsPageStatus = existing.status;
    const nowIso = params.now.toISOString();
    const list = this.cmsVersions.get(existing.id) ?? [];
    const nextVer = list.length + 1;
    const updated: AdminCmsPageSummary = {
      ...existing,
      status: 'published',
      publishedContent: structuredClone(existing.draftContent),
      publishedVersionNumber: nextVer,
      lockVersion: existing.lockVersion + 1,
      publishedAt: nowIso,
      updatedAt: nowIso,
    };
    this.cmsPages.set(existing.id, updated);
    list.unshift({
      id: crypto.randomUUID(),
      pageId: existing.id,
      versionNumber: nextVer,
      status: 'published',
      changeSummary: params.changeSummary,
      contentSnapshot: structuredClone(existing.draftContent),
      createdByUserId: params.actorUserId,
      createdAt: nowIso,
      publishedAt: nowIso,
    });
    this.cmsVersions.set(existing.id, list);
    await params.onAudit?.(updated, prevStatus, undefined);
    return updated;
  }

  async unpublishCmsPage(
    params: Parameters<CourseManagementRepository['unpublishCmsPage']>[0]
  ) {
    const existing = this.cmsPages.get(params.pageId);
    if (!existing) {
      throw new CourseRepositoryError('CMS_PAGE_NOT_FOUND', 'Page not found.', 404);
    }
    const prevStatus: CmsPageStatus = existing.status;
    const updated: AdminCmsPageSummary = {
      ...existing,
      status: 'unpublished',
      lockVersion: existing.lockVersion + 1,
      updatedAt: params.now.toISOString(),
    };
    this.cmsPages.set(existing.id, updated);
    await params.onAudit?.(updated, prevStatus, undefined);
    return updated;
  }

  async listCmsPageVersions(pageId: string) {
    return this.cmsVersions.get(pageId) ?? [];
  }

  async listPublishedPublicCourses(): Promise<readonly PublicCourseDto[]> {
    return Array.from(this.courses.values())
      .filter((c) => c.status === 'published' && c.publishedData !== null)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((c) => ({
        id: c.id,
        courseCode: c.courseCode,
        slug: c.slug,
        canonicalSlug: c.slug,
        publishedVersionNumber: c.publishedVersionNumber,
        publishedAt: c.publishedAt,
        content: structuredClone(c.publishedData!),
      }));
  }

  async getPublishedPublicCourseBySlug(
    slug: string
  ): Promise<PublicCourseResolutionResult | null> {
    const normalized = slug.toLowerCase();
    for (const c of this.courses.values()) {
      if (c.status === 'published' && c.publishedData && c.slug === normalized) {
        return {
          course: {
            id: c.id,
            courseCode: c.courseCode,
            slug: c.slug,
            canonicalSlug: c.slug,
            publishedVersionNumber: c.publishedVersionNumber,
            publishedAt: c.publishedAt,
            content: structuredClone(c.publishedData),
          },
          matchedViaAlias: false,
          canonicalSlug: c.slug,
        };
      }
    }
    const aliasCourseId = this.slugAliases.get(normalized);
    if (aliasCourseId) {
      const c = this.courses.get(aliasCourseId);
      if (c && c.status === 'published' && c.publishedData) {
        return {
          course: {
            id: c.id,
            courseCode: c.courseCode,
            slug: c.slug,
            canonicalSlug: c.slug,
            publishedVersionNumber: c.publishedVersionNumber,
            publishedAt: c.publishedAt,
            content: structuredClone(c.publishedData),
          },
          matchedViaAlias: true,
          canonicalSlug: c.slug,
        };
      }
    }
    return null;
  }

  async getPublishedPublicCmsPageBySlug(
    slug: string
  ): Promise<PublicCmsPageDto | null> {
    const normalized = slug.toLowerCase();
    for (const p of this.cmsPages.values()) {
      if (
        p.slug === normalized &&
        p.status === 'published' &&
        p.publishedContent
      ) {
        return {
          slug: p.slug,
          title: p.title,
          publishedVersionNumber: p.publishedVersionNumber,
          publishedAt: p.publishedAt,
          content: structuredClone(p.publishedContent),
        };
      }
    }
    return null;
  }
}

describe('Phase 2 — Central Course Management, Website CMS, Security & Public Isolation', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) await app.close();
    }
  });

  describe('1. Migration SQL, Seed Registry Integrity & Honest Storage Reporting', () => {
    it('contains deterministic Phase 2 migration DDL with append-only price history trigger and CHECK constraints', () => {
      const sqlPath = path.resolve(
        process.cwd(),
        'server/db/migrations/0004_phase2_courses_cms_rbac.sql'
      );
      const sqlText = fs.readFileSync(sqlPath, 'utf8');
      expect(sqlText).toContain('CREATE TABLE "courses"');
      expect(sqlText).toContain('CREATE TABLE "course_price_history"');
      expect(sqlText).toContain('CREATE TABLE "course_versions"');
      expect(sqlText).toContain('CREATE TABLE "course_media_assets"');
      expect(sqlText).toContain('CREATE TABLE "cms_pages"');
      expect(sqlText).toContain('prevent_course_price_history_mutation');
      expect(sqlText).toContain('course_media_assets_private_no_public_url_chk');
      expect(sqlText).toContain('courses.pricing.manage');
      expect(sqlText).toContain('ON CONFLICT');
    });

    it('preserves all 20 official courses without fabricating unverified fees, durations, or syllabi', () => {
      expect(OFFICIAL_20_COURSES_SEED.length).toBe(20);
      expect(OFFICIAL_20_COURSES_SEED.map((c) => c.courseCode)).toEqual(
        Array.from(
          { length: 20 },
          (_, i) => `EE-MASTER-${String(i + 1).padStart(2, '0')}`
        )
      );

      const cae = OFFICIAL_20_COURSES_SEED.find(
        (c) => c.courseCode === 'EE-MASTER-04'
      )!;
      expect(cae.slug).toBe('cae-certified-accounting-executive');
      expect(cae.content.commercial.onlineCourseFeeInr).toBe(3999);
      expect(cae.content.academic.durationMonths).toBe(8);
      expect(cae.content.digitalAccess.totalAccessMonths).toBe(12);
      expect(cae.content.academic.modules.length).toBeGreaterThan(0);

      const tally = OFFICIAL_20_COURSES_SEED.find(
        (c) => c.courseCode === 'EE-MASTER-12'
      )!;
      expect(tally.slug).toBe('tallyprime-ultimate');
      expect(tally.content.commercial.onlineCourseFeeInr).toBe(2999);
      expect(tally.content.academic.durationMonths).toBe(6);
      expect(tally.content.digitalAccess.totalAccessMonths).toBe(9);

      const pendingCourse = OFFICIAL_20_COURSES_SEED.find(
        (c) => c.courseCode === 'EE-MASTER-01'
      )!;
      expect(pendingCourse.content.commercial.onlineCourseFeeInr).toBeNull();
      expect(pendingCourse.content.academic.durationMonths).toBeNull();
      expect(pendingCourse.contentCompleteness).toBe('pending_owner_input');
    });

    it('honestly reports unconfigured object storage when storage env vars are absent', () => {
      const storage = createMediaStorageProvider({});
      const status = storage.getStatus();
      expect(status.configured).toBe(false);
      expect(status.provider).toBe('unconfigured');
      expect(status.directUploadAvailable).toBe(false);
    });
  });

  describe('2. Input Sanitization & Dangerous Payload Rejection', () => {
    it('strips script/iframe/event-handler payloads and rejects javascript: URIs and Google Drive master links', () => {
      expect(sanitizePlainText('<script>alert(1)</script>Hello')).toBe('Hello');
      expect(
        sanitizePlainText('<iframe src="https://evil.example"></iframe>Safe')
      ).toBe('Safe');
      expect(sanitizePlainText('Click onclick=alert(1) here')).not.toContain(
        'onclick='
      );
      expect(() =>
        validateSafePublicUrlOrPath('javascript:alert(1)')
      ).toThrow();
      expect(() =>
        validateSafePublicUrlOrPath(
          'https://drive.google.com/drive/folders/master-secret'
        )
      ).toThrow();
      expect(
        validateSafePublicUrlOrPath(
          'https://cdn.empowereducare.example/banner.webp'
        )
      ).toBe('https://cdn.empowereducare.example/banner.webp');
    });
  });

  describe('3. End-to-End Fastify Course Lifecycle, Pricing, Syllabus, Media, CMS & Public APIs', () => {
    async function setupTestApp() {
      const authRepo = new InMemoryAuthRepo();
      const courseRepo = new InMemoryCourseRepository();
      const auditRepo = new InMemoryAuditRepo();

      const ownerRaw = authRepo.seedSession({
        userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        email: 'owner@empowereducare.example',
        roles: ['OWNER'],
        permissions: [
          'dashboard.view',
          'courses.view',
          'courses.create',
          'courses.update',
          'courses.publish',
          'courses.archive',
          'courses.pricing.view',
          'courses.pricing.manage',
          'courses.syllabus.manage',
          'courses.media.manage',
          'courses.history.view',
          'cms.view',
          'cms.update',
          'cms.publish',
          'cms.history.view',
        ],
      });

      const editorRaw = authRepo.seedSession({
        userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        email: 'editor@empowereducare.example',
        roles: ['COURSE_MANAGER'],
        permissions: [
          'dashboard.view',
          'courses.view',
          'courses.update',
          'courses.pricing.view',
          'courses.syllabus.manage',
        ],
      });

      const app = await buildApp({
        env: TEST_ENV,
        databaseClient: createHealthyDbStub(),
        authRepository: authRepo,
        auditRepository: auditRepo,
        courseRepository: courseRepo,
        mediaStorageProvider: createMediaStorageProvider({}),
        now: () => new Date('2026-11-24T09:30:00.000Z'),
      });
      appsToClose.push(app);

      async function getCsrf(rawToken: string): Promise<string> {
        const res = await app.inject({
          method: 'GET',
          url: '/api/v1/auth/csrf',
          headers: {
            cookie: `${ADMIN_SESSION_COOKIE_NAME}=${rawToken}`,
          },
        });
        expect(res.statusCode).toBe(200);
        return (res.json() as { csrfToken: string }).csrfToken;
      }

      const ownerSession = {
        rawToken: ownerRaw.rawToken,
        csrfToken: await getCsrf(ownerRaw.rawToken),
      };
      const courseEditorNoPricing = {
        rawToken: editorRaw.rawToken,
        csrfToken: await getCsrf(editorRaw.rawToken),
      };

      return { app, courseRepo, auditRepo, ownerSession, courseEditorNoPricing };
    }

    function authHeaders(session: { rawToken: string; csrfToken: string }) {
      return {
        cookie: `${ADMIN_SESSION_COOKIE_NAME}=${session.rawToken}`,
        origin: ADMIN_ORIGIN,
        'x-csrf-token': session.csrfToken,
      };
    }

    it('creates draft course hidden from public API, publishes it, preserves slug alias on rename, and supports safe archive', async () => {
      const { app, ownerSession, auditRepo } = await setupTestApp();

      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/courses',
        headers: authHeaders(ownerSession),
        payload: {
          courseCode: 'EE-MASTER-21',
          name: 'GST Practical Bootcamp',
          slug: 'gst-practical-bootcamp',
          shortDescription: 'Hands-on GST return preparation.',
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = createRes.json().course as AdminCourseDetail;
      expect(created.status).toBe('draft');

      // Draft MUST NOT appear on public API
      const publicDraftCheck = await app.inject({
        method: 'GET',
        url: '/api/v1/public/courses/gst-practical-bootcamp',
      });
      expect(publicDraftCheck.statusCode).toBe(404);

      // Publish course -> visible publicly
      const publishRes = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/courses/${created.id}/publish`,
        headers: authHeaders(ownerSession),
        payload: { changeSummary: 'Owner approved publication of GST Bootcamp' },
      });
      expect(publishRes.statusCode).toBe(200);
      expect(publishRes.json().course.status).toBe('published');

      const publicLiveRes = await app.inject({
        method: 'GET',
        url: '/api/v1/public/courses/gst-practical-bootcamp',
      });
      expect(publicLiveRes.statusCode).toBe(200);
      expect(publicLiveRes.json().matchedViaAlias).toBe(false);

      // Edit draft with new slug & draft title
      const updateRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/admin/courses/${created.id}`,
        headers: authHeaders(ownerSession),
        payload: {
          changeSummary: 'Rename slug for clarity in draft',
          name: 'GST & E-Invoicing Bootcamp',
          slug: 'gst-einvoicing-bootcamp',
        },
      });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.json().course.hasUnpublishedDraftChanges).toBe(true);

      // Publish renamed slug -> old slug resolves cleanly via alias
      const republishRes = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/courses/${created.id}/publish`,
        headers: authHeaders(ownerSession),
        payload: { changeSummary: 'Publish updated title and slug' },
      });
      expect(republishRes.statusCode).toBe(200);

      const aliasRes = await app.inject({
        method: 'GET',
        url: '/api/v1/public/courses/gst-practical-bootcamp',
      });
      expect(aliasRes.statusCode).toBe(200);
      expect(aliasRes.json().matchedViaAlias).toBe(true);
      expect(aliasRes.json().canonicalSlug).toBe('gst-einvoicing-bootcamp');

      // Archive course -> removed from public API
      const archiveRes = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/courses/${created.id}/archive`,
        headers: authHeaders(ownerSession),
        payload: {
          nextStatus: 'archived',
          reason: 'Cohort retired for next syllabus cycle',
        },
      });
      expect(archiveRes.statusCode).toBe(200);
      expect(archiveRes.json().course.status).toBe('archived');

      const afterArchive = await app.inject({
        method: 'GET',
        url: '/api/v1/public/courses/gst-einvoicing-bootcamp',
      });
      expect(afterArchive.statusCode).toBe(404);

      expect(auditRepo.entries.some((e) => e.action === 'course.created')).toBe(true);
      expect(auditRepo.entries.some((e) => e.action === 'course.published')).toBe(true);
      expect(auditRepo.entries.some((e) => e.action === 'course.archived')).toBe(true);
    });

    it('blocks unauthorized pricing edits (403), records immutable price history on authorized edits, and supports syllabus preview + safe version restore', async () => {
      const { app, courseRepo, ownerSession, courseEditorNoPricing, auditRepo } =
        await setupTestApp();
      const firstCourse = Array.from(courseRepo.courses.values())[0];

      const deniedPricing = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/courses/${firstCourse.id}/pricing`,
        headers: authHeaders(courseEditorNoPricing),
        payload: {
          pricingType: 'paid',
          onlineCourseFeeInr: 4500,
          listFeeInr: null,
          promotionalFeeInr: null,
          discountLabel: null,
          discountValidFrom: null,
          discountValidUntil: null,
          effectiveFrom: null,
          installmentNote: null,
          paymentTerms: null,
          optionalClassroom: null,
          reason: 'Unauthorized fee change attempt',
        },
      });
      expect(deniedPricing.statusCode).toBe(403);

      const okPricing = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/courses/${firstCourse.id}/pricing`,
        headers: authHeaders(ownerSession),
        payload: {
          pricingType: 'paid',
          onlineCourseFeeInr: 4500,
          listFeeInr: 5000,
          promotionalFeeInr: null,
          discountLabel: null,
          discountValidFrom: null,
          discountValidUntil: null,
          effectiveFrom: '2026-12-01',
          installmentNote: null,
          paymentTerms: 'One-time online payment',
          optionalClassroom: null,
          feeVerificationStatus: 'owner_verified',
          reason: 'Owner approved 2026 online fee',
        },
      });
      expect(okPricing.statusCode).toBe(200);
      expect(okPricing.json().priceHistoryEntry.newOnlineFeeInr).toBe(4500);

      const syllabusRes = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/courses/${firstCourse.id}/syllabus`,
        headers: authHeaders(courseEditorNoPricing),
        payload: {
          changeSummary: 'Added Module 1 verified foundation topics',
          durationMonths: 6,
          durationLabel: '6 Months',
          modules: [
            {
              moduleNumber: 1,
              title: 'Foundation Module',
              description: 'Core fundamentals',
              topics: ['Topic A', 'Topic B'],
              topicGroups: [],
              practicalFocus: null,
              practicalTraining: ['Lab Exercise 1'],
              projectsAndAssignments: [],
              aiIntegration: [],
              learningOutcomes: ['Outcome 1'],
              durationNote: '4 Weeks',
            },
          ],
          syllabusSourceStatus: 'owner_verified',
        },
      });
      expect(syllabusRes.statusCode).toBe(200);

      const previewRes = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/courses/${firstCourse.id}/syllabus/preview`,
        headers: authHeaders(courseEditorNoPricing),
      });
      expect(previewRes.statusCode).toBe(200);
      expect(previewRes.json().previewOnly).toBe(true);
      expect(previewRes.json().draftSnapshot.academic.modules.length).toBe(1);

      const versionsRes = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/courses/${firstCourse.id}/versions`,
        headers: authHeaders(ownerSession),
      });
      expect(versionsRes.statusCode).toBe(200);
      const v1 = (versionsRes.json().versions as AdminCourseVersionSummary[]).find(
        (v) => v.versionNumber === 1
      )!;
      const restoreRes = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/courses/${firstCourse.id}/versions/${v1.id}/restore`,
        headers: authHeaders(ownerSession),
        payload: { changeSummary: 'Restore baseline v1 into working draft' },
      });
      expect(restoreRes.statusCode).toBe(200);
      expect(restoreRes.json().course.draftVersionNumber).toBeGreaterThan(1);
      expect(
        auditRepo.entries.some((e) => e.action === 'course.pricing_updated')
      ).toBe(true);
      expect(
        auditRepo.entries.some((e) => e.action === 'course.version_restored')
      ).toBe(true);
    });

    it('rejects publicUrl on private study-material / B2B white-label assets and isolates CMS drafts from public API', async () => {
      const { app, courseRepo, ownerSession } = await setupTestApp();

      const privateBadRes = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/media/metadata',
        headers: authHeaders(ownerSession),
        payload: {
          courseId: null,
          moduleNumber: null,
          assetRole: 'pdf_reference',
          fileName: 'workbook.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 204800,
          storageObjectKey: 'private/student/workbook.pdf',
          publicUrl: 'https://cdn.empowereducare.example/workbook.pdf',
          accessClassification: 'enrolled_student_readonly',
          altText: null,
        },
      });
      expect(privateBadRes.statusCode).toBe(400);

      const privateGoodRes = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/media/metadata',
        headers: authHeaders(ownerSession),
        payload: {
          courseId: null,
          moduleNumber: 1,
          assetRole: 'pdf_reference',
          fileName: 'workbook.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 204800,
          storageObjectKey: 'private/student/workbook.pdf',
          publicUrl: null,
          accessClassification: 'enrolled_student_readonly',
          altText: 'Module 1 Read-only Workbook',
        },
      });
      expect(privateGoodRes.statusCode).toBe(201);

      const homepage = Array.from(courseRepo.cmsPages.values()).find(
        (p) => p.slug === 'homepage'
      )!;
      const originalHero = homepage.publishedContent!.heroTitle;

      const cmsDraftRes = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/cms/pages/${homepage.id}`,
        headers: authHeaders(ownerSession),
        payload: {
          title: homepage.title,
          changeSummary: 'Draft headline update for admissions season',
          content: {
            ...homepage.draftContent,
            heroTitle: 'Draft New Headline Not Live Yet',
          },
        },
      });
      expect(cmsDraftRes.statusCode).toBe(200);

      const publicBeforePublish = await app.inject({
        method: 'GET',
        url: '/api/v1/public/cms/pages/homepage',
      });
      expect(publicBeforePublish.statusCode).toBe(200);
      expect(publicBeforePublish.json().page.content.heroTitle).toBe(originalHero);

      const cmsPubRes = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/cms/pages/${homepage.id}/publish`,
        headers: authHeaders(ownerSession),
        payload: { changeSummary: 'Publish updated homepage headline' },
      });
      expect(cmsPubRes.statusCode).toBe(200);

      const publicAfterPublish = await app.inject({
        method: 'GET',
        url: '/api/v1/public/cms/pages/homepage',
      });
      expect(publicAfterPublish.statusCode).toBe(200);
      expect(publicAfterPublish.json().page.content.heroTitle).toBe(
        'Draft New Headline Not Live Yet'
      );

      const xssRes = await app.inject({
        method: 'PUT',
        url: `/api/v1/admin/cms/pages/${homepage.id}`,
        headers: authHeaders(ownerSession),
        payload: {
          title: homepage.title,
          changeSummary: 'Attempt script injection',
          content: {
            ...homepage.draftContent,
            heroTitle: '<script>alert("xss")</script>Safe Home Headline',
          },
        },
      });
      expect(xssRes.statusCode).toBe(200);
      expect(xssRes.json().page.draftContent.heroTitle).toBe(
        'Safe Home Headline'
      );
      expect(xssRes.json().page.draftContent.heroTitle).not.toContain('<script');
    });

    it('updates public storefront badges & free preview content via Admin Course Editor with audit logging and parenthetical course titles', async () => {
      const { app, auditRepo, courseRepo, ownerSession } = await setupTestApp();
      const targetCourse = Array.from(courseRepo.courses.values()).find(
        (c) => c.slug === 'ai-powered-adca'
      )!;
      expect(targetCourse.name).toBe(
        'AI Powered ADCA (Advanced Diploma in Computer Applications)'
      );

      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/admin/courses/${targetCourse.id}`,
        headers: authHeaders(ownerSession),
        payload: {
          expectedLockVersion: targetCourse.lockVersion,
          changeSummary: 'Configure ADCA free preview lesson and storefront toggles',
          hasFreePreview: true,
          hasEbooksPdfs: true,
          hasRecordedVideos: false,
          freePreviewTitle: 'ADCA Module 1 — AI & Office Automation Demo',
          freePreviewContent:
            'Explore Word formatting, Excel formula basics, and practical AI prompting workflows.',
        },
      });
      expect(patchRes.statusCode).toBe(200);

      const updateAudit = auditRepo.entries.find(
        (e) => e.action === 'course.updated' && e.resourceId === targetCourse.id
      );
      expect(updateAudit).toBeTruthy();
      expect(updateAudit?.metadata?.storefrontUpdated).toBe(true);

      const pubRes = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/courses/${targetCourse.id}/publish`,
        headers: authHeaders(ownerSession),
        payload: { changeSummary: 'Publish updated ADCA storefront badges & sample preview' },
      });
      expect(pubRes.statusCode).toBe(200);

      const publicRes = await app.inject({
        method: 'GET',
        url: '/api/v1/public/courses/ai-powered-adca',
      });
      expect(publicRes.statusCode).toBe(200);
      const pubContent = publicRes.json().course.content;
      expect(pubContent.hasFreePreview).toBe(true);
      expect(pubContent.hasEbooksPdfs).toBe(true);
      expect(pubContent.hasRecordedVideos).toBe(false);
      expect(pubContent.freePreviewTitle).toBe(
        'ADCA Module 1 — AI & Office Automation Demo'
      );
      expect(pubContent.freePreviewContent).toContain('Excel formula basics');
    });
  });
});

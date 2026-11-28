// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminApp } from '../AdminApp';
import { clearInMemoryCsrfToken } from '../services/adminApi';
import type {
  AdminCmsPageSummary,
  AdminCourseDetail,
  AdminCourseListItem,
  AdminPriceHistoryEntry,
  AuthMeResponse,
  CourseOverviewMetrics,
  MediaStorageStatus,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const OWNER_FULL_ME: AuthMeResponse = {
  authenticated: true,
  sessionState: 'active',
  mfaRequired: false,
  sessionId: '11111111-1111-4111-8111-111111111111',
  mfaVerifiedAt: '2026-11-24T09:00:00.000Z',
  user: {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    email: 'owner@empowereducare.example',
    displayName: 'Primary Owner',
    status: 'active',
    mfaEnrolled: true,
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
  },
};

const VIEWER_RESTRICTED_ME: AuthMeResponse = {
  authenticated: true,
  sessionState: 'active',
  mfaRequired: false,
  sessionId: '22222222-2222-4222-8222-222222222222',
  mfaVerifiedAt: null,
  user: {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: 'viewer@empowereducare.example',
    displayName: 'Course Viewer',
    status: 'active',
    mfaEnrolled: false,
    roles: ['VIEWER'],
    permissions: ['dashboard.view', 'courses.view', 'courses.pricing.view'],
  },
};

const SAMPLE_COURSE_ITEM: AdminCourseListItem = {
  id: 'course-cae-04',
  courseCode: 'EE-MASTER-04',
  slug: 'cae-certified-accounts-executive',
  name: 'CAE (Certified Accounts Executive)',
  fullForm: 'Certified Accounts Executive',
  categoryId: null,
  categoryLabel: null,
  level: 'Intermediate',
  aiPowered: true,
  featured: true,
  displayOrder: 4,
  status: 'published',
  contentCompleteness: 'owner_verified',
  pricingType: 'paid',
  onlineCourseFeeInr: 6000,
  optionalClassroomTotalInr: 12000,
  durationMonths: 12,
  moduleCount: 6,
  draftVersionNumber: 2,
  publishedVersionNumber: 2,
  hasUnpublishedDraftChanges: false,
  lockVersion: 2,
  publishedAt: '2026-11-24T08:00:00.000Z',
  updatedAt: '2026-11-24T08:00:00.000Z',
};

const SAMPLE_COURSE_DETAIL: AdminCourseDetail = {
  ...SAMPLE_COURSE_ITEM,
  eduOsCourseId: null,
  legacySlugs: [],
  slugAliases: [],
  courseType: 'Flagship Diploma',
  archivedAt: null,
  createdAt: '2026-11-24T08:00:00.000Z',
  draftData: {
    courseCode: 'EE-MASTER-04',
    eduOsCourseId: null,
    internalCode: null,
    name: 'CAE (Certified Accounts Executive)',
    fullForm: 'Certified Accounts Executive',
    slug: 'cae-certified-accounts-executive',
    legacySlugs: [],
    courseType: 'Flagship Diploma',
    categoryId: null,
    categoryLabel: null,
    level: 'Intermediate',
    aiPowered: true,
    featured: true,
    displayOrder: 4,
    tagline: 'Practical accounts and GST training',
    shortDescription: 'Comprehensive accounting diploma.',
    fullDescription: 'Full practical accounting curriculum.',
    highlights: ['Practical GST training'],
    academic: {
      durationMonths: 12,
      durationLabel: '12 Months',
      moduleCount: 1,
      modules: [
        {
          moduleNumber: 1,
          title: 'Financial Accounting Foundations',
          description: 'Core accounting principles',
          topics: ['Journal Entries', 'Ledger Posting'],
          topicGroups: [],
          practicalFocus: null,
          practicalTraining: ['Practical Voucher Entry'],
          projectsAndAssignments: [],
          aiIntegration: [],
          learningOutcomes: ['Prepare Trial Balance'],
          durationNote: '2 Months',
        },
      ],
      practicalTraining: [],
      projects: [],
      aiIntegrationSummary: [],
      finalCapstone: null,
      learningOutcomes: ['Job-ready accounting'],
    },
    commercial: {
      pricingType: 'paid',
      currency: 'INR',
      onlineCourseFeeInr: 6000,
      listFeeInr: null,
      promotionalFeeInr: null,
      discountLabel: null,
      discountValidFrom: null,
      discountValidUntil: null,
      effectiveFrom: null,
      installmentNote: null,
      existingStudentProtectionNote:
        'Future fee changes apply only to new enrollments.',
      optionalClassroom: null,
      paymentTerms: 'One-time online fee',
    },
    digitalAccess: {
      totalAccessMonths: 15,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: null,
    },
    learningPackage: {
      learningMethodology: [],
      practicalLearningStructure: null,
      recordedVideos: true,
      ebooksReadOnly: true,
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
        studentAccessPolicyNote: 'Read-only enrolled student viewer.',
        whiteLabelPolicyNote: 'Restricted B2B partner licensing only.',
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
      promoVideoUrl: null,
    },
    seo: {
      title: null,
      description: null,
      canonicalUrl: null,
      ogImageUrl: null,
    },
    verification: {
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationMode: 'published_full',
      sourceReference: 'Owner Approved CAE Document',
      lastUpdated: '2026-11-24T08:00:00.000Z',
    },
  },
  publishedData: null,
};

const SAMPLE_PRICE_HISTORY: readonly AdminPriceHistoryEntry[] = [
  {
    id: 'ph-1',
    courseId: 'course-cae-04',
    pricingType: 'paid',
    currency: 'INR',
    previousOnlineFeeInr: 5500,
    newOnlineFeeInr: 6000,
    previousClassroomFeeInr: null,
    newClassroomFeeInr: 12000,
    previousPromotionalFeeInr: null,
    newPromotionalFeeInr: null,
    previousListFeeInr: null,
    newListFeeInr: null,
    discountLabel: null,
    discountValidFrom: null,
    discountValidUntil: null,
    effectiveAt: '2026-11-24T08:00:00.000Z',
    reason: 'Owner verified 2026 online fee baseline',
    isPublishedSnapshot: true,
    changedByUserId: OWNER_FULL_ME.user.id,
    changedByEmail: OWNER_FULL_ME.user.email,
    createdAt: '2026-11-24T08:00:00.000Z',
  },
];

const SAMPLE_CMS_PAGE: AdminCmsPageSummary = {
  id: 'cms-home-1',
  slug: 'homepage',
  title: 'Homepage',
  status: 'published',
  publishedVersionNumber: 1,
  lockVersion: 1,
  publishedAt: '2026-11-24T08:00:00.000Z',
  updatedAt: '2026-11-24T08:00:00.000Z',
  draftContent: {
    heroEyebrow: 'Established 2003 in Varanasi',
    heroTitle: 'Empowering Education. Building Careers.',
    heroSubtitle: 'Practical accounting and computer education.',
    primaryCtaLabel: 'Explore Courses',
    primaryCtaPath: '/courses',
    secondaryCtaLabel: 'Admission Enquiry',
    secondaryCtaPath: '/admissions',
    bannerNotice: null,
    seoTitle: 'Empower Educare',
    seoDescription: 'Official Empower Educare website.',
    sections: [],
  },
  publishedContent: null,
};

const SAMPLE_METRICS: CourseOverviewMetrics = {
  totalCourses: 20,
  publishedCourses: 20,
  draftCourses: 0,
  unpublishedCourses: 0,
  archivedCourses: 0,
  discontinuedCourses: 0,
  verifiedCourses: 2,
  incompleteCourses: 18,
  categoriesCount: 0,
  mediaAssetsCount: 0,
  cmsPagesTotal: 5,
  cmsPagesPublished: 5,
};

const SAMPLE_STORAGE: MediaStorageStatus = {
  configured: false,
  provider: 'unconfigured',
  bucketName: null,
  directUploadAvailable: false,
  signedReadUrlAvailable: false,
  policyNote: 'Object storage is not configured; metadata-only mode active.',
};

describe('Phase 2 Frontend Admin UI — Course Management & Website CMS', () => {
  beforeEach(() => {
    clearInMemoryCsrfToken();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function installFetchMock(mePayload: AuthMeResponse) {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (url.endsWith('/api/v1/auth/me')) {
          return jsonResponse(mePayload);
        }
        if (url.endsWith('/api/v1/auth/csrf')) {
          return jsonResponse({ csrfToken: 'test-csrf-token' });
        }
        if (url.endsWith('/api/v1/admin/courses/overview')) {
          return jsonResponse({
            metrics: SAMPLE_METRICS,
            storageStatus: SAMPLE_STORAGE,
          });
        }
        if (url.includes('/api/v1/admin/courses?') || url.endsWith('/api/v1/admin/courses')) {
          if (method === 'POST') {
            return jsonResponse({ course: SAMPLE_COURSE_DETAIL }, 201);
          }
          return jsonResponse({
            items: [SAMPLE_COURSE_ITEM],
            page: 1,
            pageSize: 25,
            total: 1,
            totalPages: 1,
          });
        }
        if (url.endsWith('/api/v1/admin/course-categories')) {
          return jsonResponse({ categories: [] });
        }
        if (url.endsWith(`/api/v1/admin/courses/${SAMPLE_COURSE_ITEM.id}/pricing`)) {
          if (method === 'PUT') {
            return jsonResponse({
              course: SAMPLE_COURSE_DETAIL,
              priceHistoryEntry: SAMPLE_PRICE_HISTORY[0],
            });
          }
          return jsonResponse({
            courseId: SAMPLE_COURSE_ITEM.id,
            courseCode: SAMPLE_COURSE_ITEM.courseCode,
            name: SAMPLE_COURSE_ITEM.name,
            lockVersion: 2,
            draftPricing: SAMPLE_COURSE_DETAIL.draftData.commercial,
            publishedPricing: SAMPLE_COURSE_DETAIL.draftData.commercial,
            feeVerificationStatus: 'owner_verified',
            priceHistory: SAMPLE_PRICE_HISTORY,
            priceHistoryImmutable: true,
          });
        }
        if (url.endsWith(`/api/v1/admin/courses/${SAMPLE_COURSE_ITEM.id}/syllabus`)) {
          return jsonResponse({
            courseId: SAMPLE_COURSE_ITEM.id,
            courseCode: SAMPLE_COURSE_ITEM.courseCode,
            name: SAMPLE_COURSE_ITEM.name,
            lockVersion: 2,
            academic: SAMPLE_COURSE_DETAIL.draftData.academic,
            syllabusSourceStatus: 'owner_verified',
          });
        }
        if (
          url.endsWith(`/api/v1/admin/courses/${SAMPLE_COURSE_ITEM.id}/syllabus/preview`)
        ) {
          return jsonResponse({
            previewOnly: true,
            isPublishedLive: true,
            draftVersionNumber: 2,
            publishedVersionNumber: 2,
            draftSnapshot: SAMPLE_COURSE_DETAIL.draftData,
          });
        }
        if (url.endsWith('/api/v1/admin/cms/pages')) {
          return jsonResponse({ pages: [SAMPLE_CMS_PAGE] });
        }
        if (url.endsWith(`/api/v1/admin/cms/pages/${SAMPLE_CMS_PAGE.id}/publish`)) {
          return jsonResponse({ page: SAMPLE_CMS_PAGE });
        }
        return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
      }
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('renders Course Pricing & Immutable Price History for OWNER and allows saving draft pricing', async () => {
    const fetchMock = installFetchMock(OWNER_FULL_ME);
    render(<AdminApp currentPath="/admin/courses/pricing" navigate={vi.fn()} />);

    expect(
      await screen.findByText('Owner verified 2026 online fee baseline')
    ).toBeTruthy();

    const reasonInput = screen.getByLabelText(
      /Mandatory Pricing Change Reason/i
    );
    fireEvent.change(reasonInput, {
      target: { value: 'Owner approved Q4 revision' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Draft Pricing/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).endsWith('/pricing') && init?.method === 'PUT'
        )
      ).toBe(true);
    });
  });

  it('hides write controls and enforces read-only pricing mode for VIEWER role without courses.pricing.manage', async () => {
    installFetchMock(VIEWER_RESTRICTED_ME);
    render(<AdminApp currentPath="/admin/courses/pricing" navigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/Read-only mode:/i)).toBeTruthy();
    });
    expect(
      screen.queryByRole('button', { name: /Save Draft Pricing/i })
    ).toBeNull();
  });

  it('denies access to /admin/cms when role lacks cms.view permission', async () => {
    installFetchMock(VIEWER_RESTRICTED_ME);
    render(<AdminApp currentPath="/admin/cms" navigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.getByText(/cms\.view/i)).toBeTruthy();
    });
  });

  it('opens non-publishing Draft Syllabus Preview modal in Syllabus Manager', async () => {
    installFetchMock(OWNER_FULL_ME);
    render(
      <AdminApp currentPath="/admin/courses/syllabus" navigate={vi.fn()} />
    );

    expect(
      await screen.findByDisplayValue('Financial Accounting Foundations')
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: /Preview Draft Syllabus/i })
    );

    expect(
      await screen.findByText(/Draft Preview Only — Not Published Live/i)
    ).toBeTruthy();
    expect(
      screen.getByText(/Module 1: Financial Accounting Foundations/i)
    ).toBeTruthy();
  });

  it('renders Website CMS editor, switches to Draft Preview, and opens Publish confirmation modal', async () => {
    const fetchMock = installFetchMock(OWNER_FULL_ME);
    render(<AdminApp currentPath="/admin/cms" navigate={vi.fn()} />);

    const draftPreviewBtn = await screen.findByRole('button', {
      name: /Draft Preview/i,
    });
    fireEvent.click(draftPreviewBtn);
    expect(
      screen.getByText(/Draft Preview Only — Not Published Live/i)
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Publish Live/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Publish CMS Page/i })
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm Publish/i }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).endsWith('/publish') && init?.method === 'POST'
        )
      ).toBe(true);
    });
  });
});

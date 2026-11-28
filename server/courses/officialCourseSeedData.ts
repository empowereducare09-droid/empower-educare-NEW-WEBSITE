import type {
  CmsPageContent,
  CourseContentCompleteness,
  CourseModuleDoc,
  CourseStatus,
  CourseStructuredContent,
  CourseStudyMaterialPolicyDoc,
} from '../db/schema/courses.js';

/**
 * EMPOWER EDUCARE — OFFICIAL 20-COURSE & CMS SEED REGISTRY (PHASE 2)
 *
 * SOURCE-OF-TRUTH INTEGRITY:
 * - Preserves all 20 official courses (`EE-MASTER-01` through `EE-MASTER-20`),
 *   exact canonical slugs, exact catalogue order, and owner-verified content for
 *   `AI POWERED CAE` (`EE-MASTER-04`) and `AI POWERED TALLYPRIME ULTIMATE` (`EE-MASTER-12`).
 * - Leaves unverified fees, durations, syllabi, eligibility, FAQs, and descriptions
 *   explicitly `null` / `[]` with `pending_owner_input` / `partial_verified` status.
 * - ZERO fabricated fees, durations, syllabi, founder claims, ratings, or testimonials.
 */

const SEED_LAST_UPDATED_ISO = '2026-11-23';

export const STANDARD_STUDY_MATERIAL_POLICY: CourseStudyMaterialPolicyDoc =
  Object.freeze({
    eligibleEnrolledStudentsOnly: true,
    entitlementAndValidityRestricted: true,
    separateAuthenticatedStudentSystem: true,
    deliveryMode: 'read_only_viewer',
    publicDownloadAllowed: false,
    exposeGoogleDriveMasterLinks: false,
    whiteLabelIncludedForNormalStudents: false,
    whiteLabelRestrictedToAuthorizedB2BPartners: true,
    studentAccessPolicyNote:
      'Course study materials are available only to eligible enrolled students based on verified course entitlement and access validity through the separate authenticated student system in read-only/view-only mode. Public download links and Google Drive master-folder links are never exposed.',
    whiteLabelPolicyNote:
      'White-label study materials are not a normal student feature and remain strictly restricted to authorized institute partners and verified paid institutional customers.',
  });

export const EXISTING_STUDENT_PROTECTION_NOTE =
  'Price changes apply only to future enrollments from the effective date. Existing enrolled students retain their original enrollment-time commercial snapshot.';

function createModuleTitleOnly(
  moduleNumber: number,
  title: string
): CourseModuleDoc {
  return Object.freeze({
    moduleNumber,
    title,
    description: null,
    topics: Object.freeze([]),
    topicGroups: Object.freeze([]),
    practicalFocus: null,
    practicalTraining: Object.freeze([]),
    projectsAndAssignments: Object.freeze([]),
    aiIntegration: Object.freeze([]),
    learningOutcomes: Object.freeze([]),
    durationNote: null,
  });
}

export interface OfficialCourseSeedEntry {
  readonly courseCode: string;
  readonly slug: string;
  readonly name: string;
  readonly fullForm: string | null;
  readonly aiPowered: boolean | null;
  readonly displayOrder: number;
  readonly status: CourseStatus;
  readonly contentCompleteness: CourseContentCompleteness;
  readonly content: CourseStructuredContent;
}

function buildPendingCourseSeed(params: {
  readonly displayOrder: number;
  readonly name: string;
  readonly slug: string;
  readonly aiPowered: boolean | null;
}): OfficialCourseSeedEntry {
  const courseCode = `EE-MASTER-${String(params.displayOrder).padStart(2, '0')}`;
  const content: CourseStructuredContent = Object.freeze({
    courseCode,
    eduOsCourseId: null,
    internalCode: null,
    name: params.name,
    fullForm: null,
    slug: params.slug,
    legacySlugs: Object.freeze([]),
    courseType: null,
    categoryId: null,
    categoryLabel: null,
    level: null,
    aiPowered: params.aiPowered,
    featured: false,
    displayOrder: params.displayOrder,
    tagline: null,
    shortDescription: null,
    fullDescription: null,
    highlights: Object.freeze([]),
    academic: Object.freeze({
      durationMonths: null,
      durationLabel: null,
      moduleCount: null,
      modules: Object.freeze([]),
      practicalTraining: Object.freeze([]),
      projects: Object.freeze([]),
      aiIntegrationSummary: Object.freeze([]),
      finalCapstone: null,
      learningOutcomes: Object.freeze([]),
    }),
    commercial: Object.freeze({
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
    }),
    digitalAccess: Object.freeze({
      totalAccessMonths: null,
      additionalAccessMonths: null,
      accessPlatform: null,
      androidAppAvailable: null,
      webAccessAvailable: null,
      accessSummaryNote: null,
    }),
    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([]),
      practicalLearningStructure: null,
      recordedVideos: null,
      ebooksReadOnly: null,
      pptsReadOnly: null,
      assignments: null,
      assessments: null,
      practicalExercises: null,
      finalPracticalExamination: null,
      certificationRequirements: Object.freeze([]),
      certificateEligibility: null,
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),
    policies: Object.freeze({
      digitalAccessValidityPolicy: null,
      additionalAccessPolicy: null,
      classroomTrainingConditions: null,
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions: null,
      refundOrCancellationPolicy: null,
    }),
    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([]),
      placementDisclaimer: null,
    }),
    faqs: Object.freeze([]),
    media: Object.freeze({
      thumbnailMediaId: null,
      bannerMediaId: null,
      galleryMediaIds: Object.freeze([]),
      promoVideoUrl: null,
    }),
    seo: Object.freeze({
      title: null,
      description: null,
      canonicalUrl: `/courses/${params.slug}`,
      ogImageUrl: null,
    }),
    verification: Object.freeze({
      syllabusSourceStatus: 'pending_owner_input',
      feeVerificationStatus: 'pending_owner_input',
      durationVerificationStatus: 'pending_owner_input',
      contentApprovalStatus: 'pending_owner_input',
      publicationMode: 'published_catalogue_only',
      sourceReference: null,
      lastUpdated: SEED_LAST_UPDATED_ISO,
    }),
  });

  return Object.freeze({
    courseCode,
    slug: params.slug,
    name: params.name,
    fullForm: null,
    aiPowered: params.aiPowered,
    displayOrder: params.displayOrder,
    status: 'published',
    contentCompleteness: 'pending_owner_input',
    content,
  });
}

const CAE_CONTENT: CourseStructuredContent = Object.freeze({
  courseCode: 'EE-MASTER-04',
  eduOsCourseId: null,
  internalCode: null,
  name: 'AI Powered CAE (Certified Accounts Executive + AI-Powered Accounting)',
  fullForm: 'Certified Accounts Executive + AI-Powered Accounting',
  slug: 'cae-certified-accounting-executive',
  legacySlugs: Object.freeze([]),
  courseType: null,
  categoryId: null,
  categoryLabel: null,
  level: null,
  aiPowered: true,
  featured: false,
  displayOrder: 4,
  tagline: null,
  shortDescription: null,
  fullDescription: null,
  highlights: Object.freeze([]),
  academic: Object.freeze({
    durationMonths: 8,
    durationLabel: '8 Months',
    moduleCount: 6,
    modules: Object.freeze([
      createModuleTitleOnly(1, 'Computer Basics + AI Foundation'),
      createModuleTitleOnly(2, 'Financial Accounting'),
      createModuleTitleOnly(3, 'TallyPrime: Basic to Advanced'),
      createModuleTitleOnly(4, 'Payroll Management'),
      createModuleTitleOnly(5, 'GST + TDS'),
      createModuleTitleOnly(6, 'Advanced Excel + MIS + AI'),
    ]),
    practicalTraining: Object.freeze([]),
    projects: Object.freeze([]),
    aiIntegrationSummary: Object.freeze([]),
    finalCapstone: null,
    learningOutcomes: Object.freeze([]),
  }),
  commercial: Object.freeze({
    pricingType: 'paid',
    currency: 'INR',
    onlineCourseFeeInr: 3999,
    listFeeInr: null,
    promotionalFeeInr: null,
    discountLabel: null,
    discountValidFrom: null,
    discountValidUntil: null,
    effectiveFrom: null,
    installmentNote: null,
    existingStudentProtectionNote: EXISTING_STUDENT_PROTECTION_NOTE,
    optionalClassroom: Object.freeze({
      available: true,
      strictlyOptional: true,
      campusLocation: 'Varanasi Campus',
      durationMonths: 8,
      installmentAmountInr: 1500,
      installmentCount: 6,
      totalClassroomFeeInr: 9000,
      combinedTotalInr: 12999,
      paymentTermsNote:
        'Optional classroom training (8 months duration) is separate from the online course fee (₹3,999) and billed in 6 installments of ₹1,500 (₹9,000 total). Combined online + optional classroom fee: ₹12,999. Classroom fee is never automatically added to the online fee.',
    }),
    paymentTerms: null,
  }),
  digitalAccess: Object.freeze({
    totalAccessMonths: 12,
    additionalAccessMonths: 4,
    accessPlatform: null,
    androidAppAvailable: null,
    webAccessAvailable: null,
    accessSummaryNote:
      '12 months total digital access (including 4 additional months beyond the 8-month academic duration).',
  }),
  learningPackage: Object.freeze({
    learningMethodology: Object.freeze([]),
    practicalLearningStructure: null,
    recordedVideos: null,
    ebooksReadOnly: null,
    pptsReadOnly: null,
    assignments: null,
    assessments: null,
    practicalExercises: null,
    finalPracticalExamination: null,
    certificationRequirements: Object.freeze([]),
    certificateEligibility: null,
    studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
  }),
  policies: Object.freeze({
    digitalAccessValidityPolicy:
      'Total digital access validity is 12 months, tracked separately from the 8-month academic training duration.',
    additionalAccessPolicy:
      'Includes 4 additional months of digital access beyond the 8-month academic duration.',
    classroomTrainingConditions:
      'Optional classroom training (8 months at Varanasi Campus) is strictly optional, separate from the ₹3,999 online course fee, and payable in 6 installments of ₹1,500 (₹9,000 total; ₹12,999 combined if opted).',
    supportAndDoubtClearing: null,
    assessmentAndCertificationConditions: null,
    refundOrCancellationPolicy: null,
  }),
  career: Object.freeze({
    targetAudience: Object.freeze([]),
    eligibility: null,
    potentialCareerRoles: Object.freeze([]),
    careerPreparation: Object.freeze([]),
    placementDisclaimer: null,
  }),
  faqs: Object.freeze([]),
  media: Object.freeze({
    thumbnailMediaId: null,
    bannerMediaId: null,
    galleryMediaIds: Object.freeze([]),
    promoVideoUrl: null,
  }),
  seo: Object.freeze({
    title: null,
    description: null,
    canonicalUrl: '/courses/cae-certified-accounting-executive',
    ogImageUrl: null,
  }),
  verification: Object.freeze({
    syllabusSourceStatus: 'partial_verified',
    feeVerificationStatus: 'owner_verified',
    durationVerificationStatus: 'owner_verified',
    contentApprovalStatus: 'partial_verified',
    publicationMode: 'published_catalogue_only',
    sourceReference:
      'Owner-verified commercial, duration, digital access, and 6-module title specification (detailed module syllabus pending owner source document)',
    lastUpdated: SEED_LAST_UPDATED_ISO,
  }),
});

const TALLY_ULTIMATE_CONTENT: CourseStructuredContent = Object.freeze({
  courseCode: 'EE-MASTER-12',
  eduOsCourseId: null,
  internalCode: null,
  name: 'AI POWERED TALLYPRIME ULTIMATE',
  fullForm:
    'Advanced Professional Accounting with TallyPrime, GST, TDS, Payroll, Inventory, MIS & AI',
  slug: 'tallyprime-ultimate',
  legacySlugs: Object.freeze([]),
  courseType: null,
  categoryId: null,
  categoryLabel: null,
  level: null,
  aiPowered: true,
  featured: false,
  displayOrder: 12,
  tagline: null,
  shortDescription: null,
  fullDescription: null,
  highlights: Object.freeze([]),
  academic: Object.freeze({
    durationMonths: 6,
    durationLabel: '6 Months',
    moduleCount: 6,
    modules: Object.freeze([
      createModuleTitleOnly(1, 'Accounting Fundamentals + TallyPrime Introduction'),
      createModuleTitleOnly(2, 'Advanced Accounting + Inventory Management'),
      createModuleTitleOnly(3, 'Advanced TallyPrime Features'),
      createModuleTitleOnly(4, 'Payroll Management'),
      createModuleTitleOnly(5, 'Data Security & Integration'),
      createModuleTitleOnly(6, 'GST + TDS in TallyPrime'),
    ]),
    practicalTraining: Object.freeze([]),
    projects: Object.freeze([]),
    aiIntegrationSummary: Object.freeze([]),
    finalCapstone: null,
    learningOutcomes: Object.freeze([]),
  }),
  commercial: Object.freeze({
    pricingType: 'paid',
    currency: 'INR',
    onlineCourseFeeInr: 2999,
    listFeeInr: null,
    promotionalFeeInr: null,
    discountLabel: null,
    discountValidFrom: null,
    discountValidUntil: null,
    effectiveFrom: null,
    installmentNote: null,
    existingStudentProtectionNote: EXISTING_STUDENT_PROTECTION_NOTE,
    optionalClassroom: Object.freeze({
      available: true,
      strictlyOptional: true,
      campusLocation: 'Varanasi Campus',
      durationMonths: 6,
      installmentAmountInr: 1500,
      installmentCount: 4,
      totalClassroomFeeInr: 6000,
      combinedTotalInr: 8999,
      paymentTermsNote:
        'Optional classroom training (6 months duration) is separate from the online course fee (₹2,999) and billed in 4 installments of ₹1,500 (₹6,000 total). Combined online + optional classroom fee: ₹8,999. Classroom fee is never automatically added to the online fee.',
    }),
    paymentTerms: null,
  }),
  digitalAccess: Object.freeze({
    totalAccessMonths: 9,
    additionalAccessMonths: 3,
    accessPlatform: null,
    androidAppAvailable: null,
    webAccessAvailable: null,
    accessSummaryNote:
      '9 months total digital access (including 3 additional months beyond the 6-month academic duration).',
  }),
  learningPackage: Object.freeze({
    learningMethodology: Object.freeze([]),
    practicalLearningStructure: null,
    recordedVideos: null,
    ebooksReadOnly: null,
    pptsReadOnly: null,
    assignments: null,
    assessments: null,
    practicalExercises: null,
    finalPracticalExamination: null,
    certificationRequirements: Object.freeze([]),
    certificateEligibility: null,
    studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
  }),
  policies: Object.freeze({
    digitalAccessValidityPolicy:
      'Total digital access validity is 9 months, tracked separately from the 6-month academic training duration.',
    additionalAccessPolicy:
      'Includes 3 additional months of digital access beyond the 6-month academic duration.',
    classroomTrainingConditions:
      'Optional classroom training (6 months at Varanasi Campus) is strictly optional, separate from the ₹2,999 online course fee, and payable in 4 installments of ₹1,500 (₹6,000 total; ₹8,999 combined if opted).',
    supportAndDoubtClearing: null,
    assessmentAndCertificationConditions: null,
    refundOrCancellationPolicy: null,
  }),
  career: Object.freeze({
    targetAudience: Object.freeze([]),
    eligibility: null,
    potentialCareerRoles: Object.freeze([]),
    careerPreparation: Object.freeze([]),
    placementDisclaimer: null,
  }),
  faqs: Object.freeze([]),
  media: Object.freeze({
    thumbnailMediaId: null,
    bannerMediaId: null,
    galleryMediaIds: Object.freeze([]),
    promoVideoUrl: null,
  }),
  seo: Object.freeze({
    title: null,
    description: null,
    canonicalUrl: '/courses/tallyprime-ultimate',
    ogImageUrl: null,
  }),
  verification: Object.freeze({
    syllabusSourceStatus: 'partial_verified',
    feeVerificationStatus: 'owner_verified',
    durationVerificationStatus: 'owner_verified',
    contentApprovalStatus: 'partial_verified',
    publicationMode: 'published_catalogue_only',
    sourceReference:
      'Owner-verified commercial, duration, digital access, and 6-module title specification (detailed module syllabus pending owner source document)',
    lastUpdated: SEED_LAST_UPDATED_ISO,
  }),
});

export const OFFICIAL_20_COURSES_SEED: readonly OfficialCourseSeedEntry[] =
  Object.freeze([
    buildPendingCourseSeed({
      displayOrder: 1,
      name: 'AI Powered ADCA (Advanced Diploma in Computer Applications)',
      slug: 'ai-powered-adca',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 2,
      name: 'AI Powered ADFA (Advanced Diploma in Financial Accounting)',
      slug: 'ai-powered-adfa',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 3,
      name: 'AI Powered BOC (Basics of Computer + Digital Skills + Artificial Intelligence)',
      slug: 'boc-basic-of-computer',
      aiPowered: true,
    }),
    Object.freeze({
      courseCode: 'EE-MASTER-04',
      slug: 'cae-certified-accounting-executive',
      name: 'AI Powered CAE (Certified Accounts Executive + AI-Powered Accounting)',
      fullForm: CAE_CONTENT.fullForm,
      aiPowered: true,
      displayOrder: 4,
      status: 'published',
      contentCompleteness: 'partial_verified',
      content: CAE_CONTENT,
    }),
    buildPendingCourseSeed({
      displayOrder: 5,
      name: 'AI Powered CCC (Course on Computer Concepts + Digital Skills + Artificial Intelligence)',
      slug: 'ccc-course-on-computer-concepts',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 6,
      name: 'AI Powered DCA (Diploma in Computer Applications)',
      slug: 'ai-powered-dca',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 7,
      name: 'AI Powered Excel Expert',
      slug: 'excel-expert',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 8,
      name: 'AI Powered MS Office Expert',
      slug: 'office-expert',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 9,
      name: 'AI POWERED TALLYPRIME BASICPRO',
      slug: 'tallyprime-basic-pro',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 10,
      name: 'AI POWERED TALLYPRIME ESSENTIALS',
      slug: 'ai-powered-tallyprime-essentials',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 11,
      name: 'AI POWERED TALLYPRIME TAXATION EXPERT',
      slug: 'ai-powered-tallyprime-taxation-expert',
      aiPowered: true,
    }),
    Object.freeze({
      courseCode: 'EE-MASTER-12',
      slug: 'tallyprime-ultimate',
      name: 'AI POWERED TALLYPRIME ULTIMATE',
      fullForm: TALLY_ULTIMATE_CONTENT.fullForm,
      aiPowered: true,
      displayOrder: 12,
      status: 'published',
      contentCompleteness: 'partial_verified',
      content: TALLY_ULTIMATE_CONTENT,
    }),
    buildPendingCourseSeed({
      displayOrder: 13,
      name: 'AI-POWERED CAREER COUNSELOR',
      slug: 'ai-powered-career-counselor',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 14,
      name: 'AI-POWERED Digital Detox',
      slug: 'ai-powered-digital-detox',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 15,
      name: 'AI-POWERED DIGITAL MARKETING',
      slug: 'ai-powered-digital-marketing',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 16,
      name: 'AI-POWERED HR Management',
      slug: 'ai-powered-hr-management',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 17,
      name: 'AI-POWERED PERSONALITY DEVELOPMENT',
      slug: 'personality-development',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 18,
      name: 'AI-POWERED SALES MANAGEMENT',
      slug: 'ai-powered-sales-management',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 19,
      name: 'AI-Powered Spoken English Essential',
      slug: 'spoken-english',
      aiPowered: true,
    }),
    buildPendingCourseSeed({
      displayOrder: 20,
      name: 'CAREER YATRA FROM CONFUSION TO CLARITY',
      slug: 'career-yatra',
      aiPowered: null,
    }),
  ]);

export interface OfficialCmsPageSeedEntry {
  readonly slug: 'homepage' | 'about' | 'founder' | 'contact' | 'global';
  readonly title: string;
  readonly content: CmsPageContent;
}

export const OFFICIAL_CMS_PAGES_SEED: readonly OfficialCmsPageSeedEntry[] =
  Object.freeze([
    {
      slug: 'homepage',
      title: 'Homepage Content',
      content: {
        heroEyebrow:
          'Established 2003 in Varanasi · Education, Technology & Skill Development',
        heroTitle: 'Empowering Education. Building Careers.',
        heroSubtitle:
          'Job-ready accounting, TallyPrime, Excel analytics, computer concepts, and AI-powered career training—built on practical classroom pedagogy in Varanasi since 2003 and delivered across India online.',
        primaryCtaLabel: 'Explore Courses',
        primaryCtaPath: '/courses',
        secondaryCtaLabel: 'Free Career Assessment',
        secondaryCtaPath: '/admissions',
        bannerNotice: null,
        seoTitle: 'Empower Educare | Empowering Education. Building Careers.',
        seoDescription:
          'Job-ready accounting, TallyPrime, Excel analytics, computer concepts, and AI-powered career training from Empower Educare, Varanasi (Est. 2003).',
        sections: [
          {
            sectionKey: 'learning_modes',
            heading:
              'Online, Classroom & Hybrid—With Transparent Fee Separation',
            subheading: 'Flexible Learning Architecture',
            body: 'Online course pricing and optional Varanasi classroom/computer lab fees are always displayed separately. Classroom fees are never added automatically to online enrollment fees.',
            ctaLabel: 'Start Free Career Assessment',
            ctaPath: '/courses',
            visible: true,
            items: [
              {
                title: 'Online Self-Paced + Guided Learning',
                detail:
                  'Structured video curriculum, practical exercises, and AI workflow modules accessible across India.',
                badge: 'Online Course Fee',
              },
              {
                title: 'Varanasi Campus Classroom & Computer Lab (Optional)',
                detail:
                  'Where optional classroom training is available, in-person lab supervision at our Varanasi campus is billed separately.',
                badge: 'Optional Classroom Fee',
              },
            ],
          },
        ],
      },
    },
    {
      slug: 'about',
      title: 'About Empower Educare',
      content: {
        heroEyebrow: 'Established 2003 · Varanasi, Uttar Pradesh',
        heroTitle:
          'From IFAP Institute (2003) to Empower Educare’s Unified Digital Ecosystem',
        heroSubtitle:
          'Built on practical discipline, real business accounting workflows, and over two decades of vocational classroom and online education in Varanasi.',
        primaryCtaLabel: 'Explore All Courses',
        primaryCtaPath: '/courses',
        secondaryCtaLabel: 'Meet Our Founder',
        secondaryCtaPath: '/founder',
        bannerNotice: null,
        seoTitle: 'About Empower Educare | Journey Since 2003',
        seoDescription:
          'Learn about Empower Educare’s institutional heritage from IFAP Institute (2003) in Varanasi to its modern online and classroom education programs.',
        sections: [
          {
            sectionKey: 'institutional_journey',
            heading: 'Our Institutional Journey',
            subheading: 'Varanasi Campus & Digital Learning Environment',
            body: 'Empower Educare combines optional hands-on classroom and computer lab training in Varanasi with structured online delivery—while ensuring legacy IFAP and Empower Educare student records remain protected and verifiable.',
            ctaLabel: 'Explore All Courses',
            ctaPath: '/courses',
            visible: true,
            items: [
              {
                title: 'IFAP Institute Founded',
                detail:
                  'Started in Varanasi with a focus on practical accounting and computerized financial training.',
                badge: '2003',
              },
              {
                title: 'Evolution into Empower Educare',
                detail:
                  'Expanded into TallyPrime, Excel, office skills, partner centers, and online courses.',
                badge: 'Growth',
              },
            ],
          },
        ],
      },
    },
    {
      slug: 'founder',
      title: 'Founder & Director Profile',
      content: {
        heroEyebrow:
          'Founder Authority Profile · Educator · Author · Curriculum Architect',
        heroTitle: 'Ashish Verma — Founder & Director, Empower Educare',
        heroSubtitle:
          'Over two decades of mentoring accounting and computer learners, authoring practical study books, and building job-ready vocational training in Varanasi.',
        primaryCtaLabel: 'Explore All Career Courses',
        primaryCtaPath: '/courses',
        secondaryCtaLabel: 'Our Institute & Journey',
        secondaryCtaPath: '/about',
        bannerNotice: null,
        seoTitle: 'Ashish Verma — Founder & Director | Empower Educare',
        seoDescription:
          'Profile of Ashish Verma, Founder of IFAP Institute (2003) and Empower Educare, Varanasi.',
        sections: [
          {
            sectionKey: 'practical_accounting',
            heading: 'Contribution to Practical Accounting Education',
            subheading: 'IFAP Institute (2003) → Empower Educare',
            body: 'Established in Varanasi in 2003 as IFAP Institute, Ashish Verma’s academic focus has centered on closing the gap between classroom commerce degrees and practical office accounting expectations—voucher accuracy, bank reconciliation, statutory taxation, and computerized financial reporting.',
            ctaLabel: 'Explore All Career Courses',
            ctaPath: '/courses',
            visible: true,
            items: [],
          },
        ],
      },
    },
    {
      slug: 'contact',
      title: 'Contact & Campus Desk',
      content: {
        heroEyebrow: 'Campus Desk & Institutional Enquiries · Varanasi, Uttar Pradesh',
        heroTitle: 'Contact Empower Educare',
        heroSubtitle:
          'Reach out for general questions, Varanasi campus visit guidance, partner inquiries, or B2B White-Label Study Material licensing. For course-specific admissions, use our dedicated Admission Enquiry page.',
        primaryCtaLabel: 'Go to Admission Enquiry',
        primaryCtaPath: '/admissions',
        secondaryCtaLabel: 'Browse Courses',
        secondaryCtaPath: '/courses',
        bannerNotice: null,
        seoTitle: 'Contact Empower Educare | Varanasi Campus & Help Desk',
        seoDescription:
          'Contact Empower Educare in Varanasi for course admissions guidance, campus visit assistance, and institutional licensing enquiries.',
        sections: [],
      },
    },
    {
      slug: 'global',
      title: 'Global Website Announcements & Notice Bar',
      content: {
        heroEyebrow: 'Empower Educare Global Settings',
        heroTitle: 'Empower Educare India Pvt. Ltd.',
        heroSubtitle:
          'Online course fees and optional Varanasi classroom fees are always shown separately. Study materials are delivered exclusively in read-only mode to eligible enrolled students.',
        primaryCtaLabel: 'Admission Enquiry',
        primaryCtaPath: '/admissions',
        secondaryCtaLabel: 'Courses',
        secondaryCtaPath: '/courses',
        bannerNotice: null,
        seoTitle: 'Empower Educare',
        seoDescription:
          'Empower Educare — Vocational Accounting, TallyPrime, Excel & AI-Powered Skill Development.',
        sections: [],
      },
    },
  ]);

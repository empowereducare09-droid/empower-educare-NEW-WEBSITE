import {
  ClassroomFeeOption,
  CourseMasterCategory,
  CourseMasterRecord,
  CourseModuleDetail,
  CourseSpecificPolicies,
  InrAmount,
  LearningPackageDetails,
  StudyMaterialPolicyMeta,
} from '../types/courseMaster';

/**
 * EMPOWER EDUCARE — CENTRAL COURSE MASTER REGISTRY (20 OFFICIAL COURSES)
 *
 * Pure TypeScript data layer (zero React/UI dependencies, zero API calls, zero storage writes).
 * Contains the exact 20 owner-supplied official courses (EE-MASTER-01..EE-MASTER-20) in official
 * catalogue order.
 *
 * SOURCE-OF-TRUTH GOVERNANCE:
 * - All 20 official courses carry owner-verified duration, online access validity, separated online
 *   course fees and optional classroom terms, module structures, learning outcomes, assessment,
 *   and certification criteria without inventing unapproved claims or regulatory affiliations.
 * - Optional classroom training remains strictly separated from online course fees and is never
 *   auto-bundled. Courses without optional classroom pricing explicitly keep it null / unavailable.
 * - Strictly excludes NSDC anywhere in titles, descriptions, policies, or certification terms.
 */

const LAST_UPDATED_ISO = '2026-11-25';

const STANDARD_STUDY_MATERIAL_POLICY: StudyMaterialPolicyMeta = Object.freeze({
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

function createDefaultLearningPackage(): LearningPackageDetails {
  return Object.freeze({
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
  });
}

function createEmptyCoursePolicies(): CourseSpecificPolicies {
  return Object.freeze({
    digitalAccessValidityPolicy: null,
    additionalAccessPolicy: null,
    classroomTrainingConditions: null,
    supportAndDoubtClearing: null,
    assessmentAndCertificationConditions: null,
    refundOrCancellationPolicy: null,
  });
}

function createModuleTitleOnly(moduleNumber: number, title: string): CourseModuleDetail {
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

function createDetailedModule(params: {
  moduleNumber: number;
  title: string;
  durationNote?: string | null;
  description?: string | null;
  topics?: readonly string[];
  topicGroups?: readonly { topicTitle: string; subtopics: readonly string[] }[];
  practicalFocus?: string | null;
  practicalTraining?: readonly string[];
  projectsAndAssignments?: readonly string[];
  aiIntegration?: readonly string[];
  learningOutcomes?: readonly string[];
}): CourseModuleDetail {
  return Object.freeze({
    moduleNumber: params.moduleNumber,
    title: params.title,
    description: params.description ?? null,
    topics: Object.freeze(params.topics ?? []),
    topicGroups: Object.freeze(
      (params.topicGroups ?? []).map((g) =>
        Object.freeze({
          topicTitle: g.topicTitle,
          subtopics: Object.freeze(g.subtopics),
        })
      )
    ),
    practicalFocus: params.practicalFocus ?? null,
    practicalTraining: Object.freeze(params.practicalTraining ?? []),
    projectsAndAssignments: Object.freeze(params.projectsAndAssignments ?? []),
    aiIntegration: Object.freeze(params.aiIntegration ?? []),
    learningOutcomes: Object.freeze(params.learningOutcomes ?? []),
    durationNote: params.durationNote ?? null,
  });
}

function createPendingCourseRecord(params: {
  catalogOrder: number;
  name: string;
  slug: string;
  aiPowered: boolean | null;
}): CourseMasterRecord {
  const paddedOrder = String(params.catalogOrder).padStart(2, '0');
  return Object.freeze({
    id: `EE-MASTER-${paddedOrder}`,
    eduOsCourseId: null,
    code: null,
    catalogOrder: params.catalogOrder,
    name: params.name,
    fullForm: null,
    slug: params.slug,
    legacySlugs: Object.freeze([]),
    category: null,
    level: null,
    aiPowered: params.aiPowered,
    tagline: null,
    shortDescription: null,
    fullDescription: null,
    featured: false,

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
      onlineCourseFeeInr: null,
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

    learningPackage: createDefaultLearningPackage(),

    policies: createEmptyCoursePolicies(),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([]),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: null,
      description: null,
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'pending_owner_input',
      feeVerificationStatus: 'pending_owner_input',
      durationVerificationStatus: 'pending_owner_input',
      contentApprovalStatus: 'pending_owner_input',
      publicationStatus: 'published_catalogue_only',
      sourceReference: null,
      lastUpdated: LAST_UPDATED_ISO,
    }),
  });
}

/**
 * Approved category registry.
 * Intentionally empty until the project owner formally confirms the official category taxonomy.
 */
export const COURSE_MASTER_CATEGORIES: readonly CourseMasterCategory[] = Object.freeze([]);

/**
 * Explicit legacy / alternate slug alias mapping so canonical routes and brochure aliases
 * resolve deterministically to the same Central Course Master entry.
 */
export const LEGACY_COURSE_SLUG_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'ai-powered-boc': 'boc-basic-of-computer',
  'ai-powered-cae': 'cae-certified-accounting-executive',
  cae: 'cae-certified-accounting-executive',
  'ai-powered-ccc': 'ccc-course-on-computer-concepts',
  'ai-powered-excel-expert': 'excel-expert',
  'excel-essential-to-ultimate': 'excel-expert',
  'ai-powered-ms-office-expert': 'office-expert',
  'ai-powered-tallyprime-basicpro': 'tallyprime-basic-pro',
  'ai-powered-tallyprime-basic-pro': 'tallyprime-basic-pro',
  'ai-powered-tallyprime-ultimate': 'tallyprime-ultimate',
  'ai-powered-digital-detox': 'digital-detox',
  'ai-powered-hr-management': 'certificate-in-hr-management',
  'personality-development': 'ai-powered-personality-development',
  'ai-powered-sales-management': 'certificate-in-sales-management',
  'spoken-english': 'ai-powered-spoken-english-essential',
  'career-yatra-from-confusion-to-clarity': 'career-yatra',
});

/**
 * Official 20-Course Central Master Registry in exact owner-approved order.
 */
export const COURSE_MASTER_LIST: readonly CourseMasterRecord[] = Object.freeze([
  // 1. AI Powered ADCA (Advanced Diploma in Computer Application) — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-01',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 1,
    name: 'AI Powered ADCA (Advanced Diploma in Computer Applications)',
    fullForm: 'Advanced Diploma in Computer Applications',
    slug: 'ai-powered-adca',
    legacySlugs: Object.freeze([]),
    category: null,
    level: null,
    aiPowered: true,
    tagline:
      'Online Digital Course (Android App & Web) + Optional Face-to-Face Classroom Training (Varanasi)',
    shortDescription:
      '12-Month comprehensive computer application & AI productivity diploma with 18 Months total digital access (12 Months + 6 Months additional digital access at no extra fee), 6 core modules, 35+ practical & capstone projects, and optional Varanasi classroom lab training.',
    fullDescription:
      'AI Powered ADCA (Advanced Diploma in Computer Application) delivers a structured 12-Month academic roadmap across Computer Fundamentals, Typing, AI Foundations & Prompt Engineering, MS Office + AI Productivity, Internet/Email/Cyber Safety, Graphic Designing with Canva & Photoshop, TallyPrime + Accounting + GST/Payroll + AI, and Web Development (HTML, CSS, JavaScript Basics, Bootstrap, WordPress & Elementor + AI), culminating in Month 12 Cross-Module Activities, 5 Practical Project Lab assignments, the Final Capstone Project: AI Powered Digital Business Project, and Career Preparation.',
    featured: false,

    academic: Object.freeze({
      durationMonths: 12,
      durationLabel: '12 Months',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'COMPUTER FUNDAMENTALS + Typing + AI Foundation',
          durationNote: 'Months 1–2',
          topicGroups: [
            { topicTitle: 'A. Computer Fundamentals', subtopics: [] },
            { topicTitle: 'B. AI Fundamentals', subtopics: [] },
            { topicTitle: 'C. Prompt Engineering', subtopics: [] },
            { topicTitle: 'D. AI Verification and Responsible AI', subtopics: [] },
          ],
          practicalTraining: [
            'Software: Windows, ChatGPT, Google Gemini, Microsoft Copilot',
            'Typing speed & accuracy practice',
          ],
          aiIntegration: ['AI Fundamentals, Prompt Engineering, AI Verification and Responsible AI'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'MS OFFICE + AI Productivity',
          durationNote: 'Months 3–4',
          topicGroups: [
            { topicTitle: 'A. MS Word + AI', subtopics: [] },
            { topicTitle: 'B. MS Excel + AI', subtopics: [] },
            { topicTitle: 'C. MS PowerPoint + AI', subtopics: [] },
          ],
          projectsAndAssignments: ['13 practical projects across Word, Excel, PowerPoint'],
          aiIntegration: ['AI-assisted productivity across MS Word, MS Excel, and MS PowerPoint'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'INTERNET, EMAIL, CYBER SAFETY + AI Integration',
          durationNote: 'Month 5',
          topicGroups: [
            { topicTitle: 'A. Internet & Digital Skills', subtopics: [] },
            { topicTitle: 'B. Email Management', subtopics: [] },
            { topicTitle: 'C. Cyber Safety', subtopics: [] },
            { topicTitle: 'D. AI Integration', subtopics: [] },
          ],
          practicalTraining: ['Google Drive, Docs, Forms'],
          aiIntegration: ['AI Integration across cloud workspace & digital productivity'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'GRAPHIC DESIGNING + AI-Assisted Creativity',
          durationNote: 'Months 6–7',
          topicGroups: [
            { topicTitle: 'A. Design Fundamentals', subtopics: [] },
            { topicTitle: 'B. AI-Assisted Creativity', subtopics: [] },
            { topicTitle: 'C. AI + Canva and Photoshop', subtopics: [] },
          ],
          projectsAndAssignments: ['6 branding/design projects'],
          aiIntegration: ['AI-Assisted Creativity with Canva and Photoshop'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'TALLYPRIME + ACCOUNTING + AI Application',
          durationNote: 'Months 8–9',
          topicGroups: [
            { topicTitle: 'A. Financial Accounting', subtopics: [] },
            { topicTitle: 'B. TallyPrime', subtopics: [] },
            { topicTitle: 'C. GST, Payroll and Compliance', subtopics: [] },
            { topicTitle: 'D. AI Integration in Accounting', subtopics: [] },
          ],
          projectsAndAssignments: ['6 accounting/GST/payroll projects'],
          aiIntegration: ['AI Integration in Accounting'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'WEB DEVELOPMENT + AI Integration',
          durationNote: 'Months 10–11',
          topicGroups: [
            { topicTitle: 'A. HTML', subtopics: [] },
            { topicTitle: 'B. CSS', subtopics: [] },
            { topicTitle: 'C. JavaScript Basics', subtopics: [] },
            { topicTitle: 'D. Bootstrap', subtopics: [] },
            { topicTitle: 'E. WordPress and Elementor', subtopics: [] },
            { topicTitle: 'F. AI + Website Development', subtopics: [] },
          ],
          projectsAndAssignments: ['5 website projects'],
          aiIntegration: ['AI + Website Development'],
        }),
      ]),
      practicalTraining: Object.freeze([
        'Month 12 & Cross-Module Activities: Integrated AI Productivity, Business Skills and Automation',
        '5 Practical Project Lab assignments',
        'Career Preparation',
        'Optional Varanasi Classroom Training: 1 Hour Daily, Flexible Batches, 12-Month Academic Duration',
      ]),
      projects: Object.freeze([
        '13 practical projects across Word, Excel, PowerPoint (Module 02)',
        '6 branding/design projects (Module 04)',
        '6 accounting/GST/payroll projects (Module 05)',
        '5 website projects (Module 06)',
        '5 Practical Project Lab assignments (Month 12 & Cross-Module Activities)',
      ]),
      aiIntegrationSummary: Object.freeze([
        'Month 12 & Cross-Module Activities: Integrated AI Productivity, Business Skills and Automation',
        'Responsible AI, Prompt Engineering & Verification integrated across Office, Design, Accounting (TallyPrime), and Web Development',
      ]),
      finalCapstone: 'Final Capstone Project: AI Powered Digital Business Project + Career Preparation',
      learningOutcomes: Object.freeze([
        'Operate Windows & AI Assistants (ChatGPT, Google Gemini, Microsoft Copilot) with typing fluency and verification discipline',
        'Execute 13 MS Office productivity projects across Word, Excel, and PowerPoint + Google Drive, Docs, and Forms',
        'Deliver 6 graphic design & branding projects with Canva and Photoshop, 6 TallyPrime/GST/payroll projects, and 5 web development projects',
        'Complete Month 12 Integrated AI Productivity, Business Skills & Automation lab and the AI Powered Digital Business Project capstone',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 4999,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi',
        durationMonths: 12,
        installmentAmountInr: 1500,
        installmentCount: 7,
        totalClassroomFeeInr: 10500,
        combinedTotalInr: 15499,
        paymentTermsNote:
          'Optional Varanasi Classroom Training: ₹1,500 per month × 7 monthly installments (Total ₹10,500) — 1 Hour Daily, Flexible Batches, 12-Month Academic Duration (Combined Digital + Classroom fee: ₹15,499/-; Digital Course purchased separately; subject to batch availability).',
      }),
      paymentTerms:
        'Online Course Fee: ₹4,999/- (One-Time Payment). Optional Varanasi Classroom Training: ₹1,500 per month × 7 monthly installments (Total ₹10,500). Combined Digital + Classroom fee: ₹15,499/- (Digital Course purchased separately; subject to batch availability).',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 18,
      additionalAccessMonths: 6,
      accessPlatform: 'Online Digital Course (Android App & Web) + Optional Face-to-Face Classroom Training (Varanasi)',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote:
        '18 Months Total Digital Access (12 Months + 6 Months additional digital access at no extra fee).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([
        '12-Month Academic Roadmap across 6 structured modules + Month 12 Integrated Cross-Module Activities & Career Preparation',
        'Delivery Mode: Online Digital Course (Android App & Web) + Optional Face-to-Face Classroom Training (Varanasi)',
      ]),
      practicalLearningStructure:
        '13 Word/Excel/PowerPoint projects + 6 branding/design projects + 6 accounting/GST/payroll projects + 5 website projects + 5 Practical Project Lab assignments + Final Capstone Project: AI Powered Digital Business Project.',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: 'All compulsory module assignments + 5 Practical Project Lab assignments',
      assessments:
        'Minimum qualifying score: 33% in each mandatory stage and overall aggregate. 6-tier Letter Grade Scale: Grade A (85% to <100% Excellent), Grade B (75% to <85% Very Good), Grade C (65% to <75% Good), Grade D (50% to <65% Satisfactory), Grade E (33% to <50% Needs Improvement - Pass), Grade F (Below 33% Fail).',
      practicalExercises: 'Practicals, AI tasks, 5 Practical Project Lab assignments, and live software workflows',
      finalPracticalExamination:
        'Final Capstone Project: AI Powered Digital Business Project + Viva & Final Exam (Minimum 33% qualifying score required)',
      certificationRequirements: Object.freeze([
        'Minimum 75% attendance (for optional classroom learners)',
        'All compulsory assignments passed',
        'Minimum 33% in each mandatory stage (module assessments, practicals, AI tasks, capstone/viva, and final exam) and overall aggregate',
        '6-tier Letter Grade Scale: Grade A (85% to <100% Excellent), Grade B (75% to <85% Very Good), Grade C (65% to <75% Good), Grade D (50% to <65% Satisfactory), Grade E (33% to <50% Needs Improvement - Pass), Grade F (Below 33% Fail)',
        'All dues cleared',
      ]),
      certificateEligibility:
        'Minimum 75% attendance (for optional classroom learners), all compulsory assignments passed, minimum 33% in module assessments, practicals, AI tasks, capstone/viva, and final exam, plus all dues cleared.',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy:
        'Total Digital Access: 18 Months (12 Months Academic Course Duration + 6 Months additional digital access at no extra fee).',
      additionalAccessPolicy:
        'Includes 6 Months additional digital access at no extra fee beyond the 12-Month Academic Course Duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom Training: ₹1,500 per month × 7 monthly installments (Total ₹10,500) — 1 Hour Daily, Flexible Batches, 12-Month Academic Duration (Combined Digital + Classroom fee: ₹15,499/-; Digital Course purchased separately; subject to batch availability).',
      supportAndDoubtClearing:
        'Delivery Mode: Online Digital Course (Android App & Web) + Optional Face-to-Face Classroom Training (Varanasi).',
      assessmentAndCertificationConditions:
        'Minimum qualifying score: 33% in each mandatory stage and overall aggregate. 6-tier Letter Grade Scale: Grade A (85% to <100% Excellent), Grade B (75% to <85% Very Good), Grade C (65% to <75% Good), Grade D (50% to <65% Satisfactory), Grade E (33% to <50% Needs Improvement - Pass), Grade F (Below 33% Fail). Certificate Eligibility: Minimum 75% attendance (for optional classroom learners), all compulsory assignments passed, minimum 33% in module assessments, practicals, AI tasks, capstone/viva, and final exam, plus all dues cleared.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([
        'Class 12 pass students',
        'Graduates & freshers',
        'Beginners interested in computer education',
        'Job seekers & office-job aspirants',
        'Commerce & non-commerce students',
        'Business owners & working professionals',
      ]),
      eligibility:
        'Class 12 pass students, Graduates & freshers, Beginners interested in computer education, Job seekers & office-job aspirants, Commerce & non-commerce students, Business owners & working professionals.',
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze(['Month 12 Career Preparation & AI Powered Digital Business Project Capstone']),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered ADCA (Advanced Diploma in Computer Application) – Empower Educare',
      description:
        '12-Month AI Powered ADCA with 18 Months Digital Access (₹4,999/- Online One-Time) and Optional Varanasi Classroom Training (₹1,500/month × 7 installments).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference: 'Owner-Verified Official Course 01 Specification (AI Powered ADCA)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 2. AI Powered ADFA — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-02',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 2,
    name: 'AI Powered ADFA (Advanced Diploma in Financial Accounting)',
    fullForm: 'Advanced Diploma in Financial Accounting',
    slug: 'ai-powered-adfa',
    legacySlugs: Object.freeze([]),
    category: null,
    level: null,
    aiPowered: true,
    tagline: 'Advanced Diploma in Financial Accounting with TallyPrime, GST, TDS, Payroll, Advanced Excel & AI',
    shortDescription:
      '12-Month comprehensive financial accounting program with 18 Months total digital access (12M + 6M bonus), E-Books + Recorded Videos + PPTs, 6 Modules, 6 Projects & Final Capstone.',
    fullDescription:
      'AI Powered ADFA (Advanced Diploma in Financial Accounting) builds complete proficiency across Computer Basics & AI Fundamentals, Accounting Fundamentals & TallyPrime, Advanced Accounting & Inventory Management, GST/TDS/Payroll Management, Advanced Excel + MIS + AI Business Analysis, and Personality Development & Workplace Readiness.',
    featured: false,

    academic: Object.freeze({
      durationMonths: 12,
      durationLabel: '12 Months',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Computer Basics & AI Fundamentals',
          topics: ['Computer Basics', 'AI Fundamentals'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Accounting Fundamentals + TallyPrime Introduction',
          topics: ['Accounting Fundamentals', 'TallyPrime Introduction'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Advanced Accounting + Inventory Management + Advanced TallyPrime Features',
          topics: ['Advanced Accounting', 'Inventory Management', 'Advanced TallyPrime Features'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'GST + TDS + Payroll Management',
          topics: ['GST Compliance', 'TDS Management', 'Payroll Management'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Advanced Excel + MIS + AI Business Analysis',
          topics: ['Advanced Excel', 'MIS Reporting', 'AI Business Analysis'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Personality Development & Workplace Readiness',
          topics: ['Personality Development', 'Workplace Readiness'],
          projectsAndAssignments: ['6 Projects & Final Capstone'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Books + Recorded Videos + PPTs', 'Practical accounting, GST, TDS, payroll & MIS lab work']),
      projects: Object.freeze(['6 Projects & Final Capstone']),
      aiIntegrationSummary: Object.freeze(['AI Fundamentals & AI Business Analysis integrated across financial accounting workflows']),
      finalCapstone: 'Final Capstone Project',
      learningOutcomes: Object.freeze([]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 4999,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 12,
        installmentAmountInr: 1500,
        installmentCount: 7,
        totalClassroomFeeInr: 10500,
        combinedTotalInr: 15499,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,500/month × 7 installments = ₹10,500 (Combined: ₹15,499/-, 12M academic duration, 1 hr daily).',
      }),
      paymentTerms: '₹4,999/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 18,
      additionalAccessMonths: 6,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '18 Months Total Digital Access (12M + 6M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      practicalLearningStructure: '6 Projects & Final Capstone across Financial Accounting, TallyPrime, GST, TDS, Payroll & Advanced Excel MIS',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '6 Projects & Final Capstone',
      assessments: null,
      practicalExercises: null,
      finalPracticalExamination: 'Final Capstone',
      certificationRequirements: Object.freeze([]),
      certificateEligibility: null,
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Digital Access: 18 Months (12M academic duration + 6M bonus).',
      additionalAccessPolicy: '6 Months bonus digital access beyond the 12-month academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,500/month × 7 installments = ₹10,500 (Combined: ₹15,499/-, 12M academic duration, 1 hr daily).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions: null,
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze(['Personality Development & Workplace Readiness (Module 6)']),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered ADFA (Advanced Diploma in Financial Accounting) – Empower Educare',
      description:
        '12-Month AI Powered ADFA with 18 Months Digital Access (₹4,999/- Online One-Time) and Optional Varanasi Classroom Training (₹1,500/month × 7 installments).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference: 'Owner-Verified Official Course 02 Specification (AI Powered ADFA)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 3. AI Powered BOC — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-03',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 3,
    name: 'AI Powered BOC (Basics of Computer + Digital Skills + Artificial Intelligence)',
    fullForm: 'Basics of Computer + Digital Skills + Artificial Intelligence',
    slug: 'boc-basic-of-computer',
    legacySlugs: Object.freeze(['ai-powered-boc']),
    category: null,
    level: 'Beginner',
    aiPowered: true,
    tagline: 'Basics of Computer + Digital Skills + Artificial Intelligence',
    shortDescription:
      '3 Months / 90 Days foundational computer & digital AI course with 6 Months / 180 Days total online access (90D + 90D bonus), ₹499/- one-time online fee, and optional Varanasi classroom lab.',
    fullDescription:
      'AI Powered BOC covers Typing & Computer Fundamentals, Windows & File Management, MS Word + AI-Assisted Documents, MS Excel + AI-Assisted Data Work, MS PowerPoint + AI-Assisted Presentations, and Internet, Email, Digital Services + AI across 6 structured modules and 5 practical projects.',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months / 90 Days',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Typing & Computer Fundamentals',
          topics: ['Typing Practice', 'Computer Fundamentals'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Windows & File Management',
          topics: ['Windows Operating System', 'File & Folder Management'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'MS Word + AI-Assisted Documents',
          topics: ['MS Word', 'AI-Assisted Documents'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'MS Excel + AI-Assisted Data Work',
          topics: ['MS Excel', 'AI-Assisted Data Work'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'MS PowerPoint + AI-Assisted Presentations',
          topics: ['MS PowerPoint', 'AI-Assisted Presentations'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Internet, Email, Digital Services + AI',
          topics: ['Internet & Web', 'Email Management', 'Digital Services + AI'],
          projectsAndAssignments: ['5 Projects'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Book + Recorded Video Lectures']),
      projects: Object.freeze(['5 Projects']),
      aiIntegrationSummary: Object.freeze(['AI-Assisted Documents, Data Work, Presentations & Everyday Digital Services']),
      finalCapstone: null,
      learningOutcomes: Object.freeze([]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1200,
        installmentCount: 2,
        totalClassroomFeeInr: 2400,
        combinedTotalInr: 2899,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,200/month × 2 installments = ₹2,400 (Combined: ₹2,899/-, 3M duration).',
      }),
      paymentTerms: '₹499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months / 180 Days Total Online Access (90D + 90D bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Book + Recorded Video Lectures']),
      practicalLearningStructure: '5 Practical Projects across Windows, MS Word, MS Excel, MS PowerPoint, Internet & Digital Services',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: false,
      assignments: '5 Projects',
      assessments: null,
      practicalExercises: null,
      finalPracticalExamination: null,
      certificationRequirements: Object.freeze([]),
      certificateEligibility: null,
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months / 180 Days (90D academic + 90D bonus).',
      additionalAccessPolicy: '90 Days (3 Months) bonus online access included.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,200/month × 2 installments = ₹2,400 (Combined: ₹2,899/-, 3M duration).',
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

    seo: Object.freeze({
      title: 'AI Powered BOC (Basics of Computer + Digital Skills + AI) – Empower Educare',
      description:
        '3 Months / 90 Days AI Powered BOC with 6 Months / 180 Days Total Online Access (₹499/- One-Time) and Optional Varanasi Classroom Training (₹1,200/month × 2 installments).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference: 'Owner-Verified Official Course 03 Specification (AI Powered BOC)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 4. AI Powered CAE — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-04',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 4,
    name: 'AI Powered CAE (Certified Accounts Executive + AI-Powered Accounting)',
    fullForm: 'Certified Accounts Executive + AI-Powered Accounting',
    slug: 'cae-certified-accounting-executive',
    legacySlugs: Object.freeze(['ai-powered-cae', 'cae']),
    category: null,
    level: null,
    aiPowered: true,
    tagline: 'Certified Accounts Executive + AI-Powered Accounting',
    shortDescription:
      '8-Month Certified Accounts Executive program with 12 Months total digital access (8M + 4M bonus), Recorded Videos + E-Books + PPTs, 6 Modules, 5 Projects & Final Capstone.',
    fullDescription:
      'AI Powered CAE prepares accounts executives across Computer Basics + AI Foundation, Financial Accounting, TallyPrime: Basic to Advanced, Payroll Management, GST + TDS, and Advanced Excel + MIS + AI, supported by 5 Projects & Final Capstone.',
    featured: false,

    academic: Object.freeze({
      durationMonths: 8,
      durationLabel: '8 Months',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Computer Basics + AI Foundation',
          topics: ['Computer Basics', 'AI Foundation'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Financial Accounting',
          topics: ['Financial Accounting Principles', 'Vouchers, Ledgers & Final Accounts'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'TallyPrime: Basic to Advanced',
          topics: ['TallyPrime Fundamentals', 'Advanced TallyPrime Features & Inventory'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Payroll Management',
          topics: ['Payroll Masters, Attendance & Statutory Deductions'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'GST + TDS',
          topics: ['GST Billing & Returns', 'TDS Compliance'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Advanced Excel + MIS + AI',
          topics: ['Advanced Excel Formulas & Pivot Tables', 'MIS Reporting', 'AI in Accounting'],
          projectsAndAssignments: ['5 Projects & Final Capstone'],
        }),
      ]),
      practicalTraining: Object.freeze(['Recorded Videos + E-Books + PPTs']),
      projects: Object.freeze(['5 Projects & Final Capstone']),
      aiIntegrationSummary: Object.freeze(['AI Foundation & AI-assisted Excel/MIS accounting workflows']),
      finalCapstone: 'Final Capstone Project',
      learningOutcomes: Object.freeze([]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 3999,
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
          'Optional Varanasi Classroom: ₹1,500/month × 6 installments = ₹9,000 (Combined: ₹12,999/-, 8M duration).',
      }),
      paymentTerms: '₹3,999/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 12,
      additionalAccessMonths: 4,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '12 Months Total Digital Access (8M + 4M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['Recorded Videos + E-Books + PPTs']),
      practicalLearningStructure: '5 Projects & Final Capstone across Financial Accounting, TallyPrime, Payroll, GST + TDS & Advanced Excel MIS',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '5 Projects & Final Capstone',
      assessments: null,
      practicalExercises: null,
      finalPracticalExamination: 'Final Capstone',
      certificationRequirements: Object.freeze([]),
      certificateEligibility: null,
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy:
        'Total Digital Access: 12 Months (8M academic duration + 4M bonus).',
      additionalAccessPolicy:
        '4 Months bonus digital access beyond the 8-month academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,500/month × 6 installments = ₹9,000 (Combined: ₹12,999/-, 8M duration).',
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

    seo: Object.freeze({
      title: 'AI Powered CAE (Certified Accounts Executive + AI-Powered Accounting) – Empower Educare',
      description:
        '8-Month AI Powered CAE with 12 Months Digital Access (₹3,999/- Online One-Time) and Optional Varanasi Classroom Training (₹1,500/month × 6 installments).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference: 'Owner-Verified Official Course 04 Specification (AI Powered CAE)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 5. AI Powered CCC — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-05',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 5,
    name: 'AI Powered CCC (Course on Computer Concepts + Digital Skills + Artificial Intelligence)',
    fullForm: 'Course on Computer Concepts + Digital Skills + Artificial Intelligence',
    slug: 'ccc-course-on-computer-concepts',
    legacySlugs: Object.freeze(['ai-powered-ccc']),
    category: null,
    level: 'Beginner',
    aiPowered: true,
    tagline: 'Course on Computer Concepts + Digital Skills + Artificial Intelligence (with NIELIT CCC Exam Prep)',
    shortDescription:
      '3 Months (90 Days) CCC + AI program with 6 Months total online access (3M + 3M bonus), ₹599/- one-time online fee (NIELIT Examination Fee: ₹600/- Extra, paid separately per official NIELIT notification), and optional Varanasi classroom training.',
    fullDescription:
      'AI Powered CCC combines the complete 6-module Computer Concepts curriculum (Computer Fundamentals + Windows + Typing, MS Word + AI-Assisted Document Work, MS Excel + AI-Assisted Data Work, MS PowerPoint + AI-Assisted Presentation, Internet + WWW + Email + Digital Services + Digital Finance, and Cyber Security + AI + Future Digital Skills) with 6 Projects, Final Assignment & NIELIT CCC Exam Prep.',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months (90 Days)',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Computer Fundamentals + Windows + Typing',
          topics: ['Computer Fundamentals', 'Windows Operating System', 'Typing Practice'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'MS Word + AI-Assisted Document Work',
          topics: ['MS Word', 'AI-Assisted Document Work'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'MS Excel + AI-Assisted Data Work',
          topics: ['MS Excel', 'AI-Assisted Data Work'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'MS PowerPoint + AI-Assisted Presentation',
          topics: ['MS PowerPoint', 'AI-Assisted Presentation'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Internet + WWW + Email + Digital Services + Digital Finance',
          topics: ['Internet & WWW', 'Email', 'Digital Services', 'Digital Finance'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Cyber Security + AI + Future Digital Skills',
          topics: ['Cyber Security', 'AI & Future Digital Skills'],
          projectsAndAssignments: ['6 Projects, Final Assignment & NIELIT CCC Exam Prep'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Books + Recorded Videos + PPTs', 'NIELIT CCC Exam Prep']),
      projects: Object.freeze(['6 Projects, Final Assignment & NIELIT CCC Exam Prep']),
      aiIntegrationSummary: Object.freeze(['AI-Assisted Document Work, Data Work, Presentation & Future Digital Skills']),
      finalCapstone: 'Final Assignment & NIELIT CCC Exam Prep',
      learningOutcomes: Object.freeze([]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 599,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1200,
        installmentCount: 2,
        totalClassroomFeeInr: 2400,
        combinedTotalInr: 2999,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,200/month × 2 installments = ₹2,400 (Combined Digital + Classroom: ₹2,999/-, 3M duration). NIELIT Examination Fee: ₹600/- Extra, paid separately per official NIELIT notification.',
      }),
      paymentTerms:
        '₹599/- (One-Time Online Fee; NIELIT Examination Fee: ₹600/- Extra, paid separately per official NIELIT notification)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months Total Online Access (3M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      practicalLearningStructure: '6 Projects, Final Assignment & NIELIT CCC Exam Prep',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '6 Projects & Final Assignment',
      assessments: 'NIELIT CCC Exam Prep (NIELIT Examination Fee: ₹600/- Extra, paid separately per official NIELIT notification)',
      practicalExercises: null,
      finalPracticalExamination: 'Final Assignment & NIELIT CCC Exam Prep',
      certificationRequirements: Object.freeze([
        'NIELIT Examination Fee: ₹600/- Extra, paid separately per official NIELIT notification',
      ]),
      certificateEligibility:
        'Course completion + separate official NIELIT CCC exam registration (NIELIT Examination Fee: ₹600/- Extra, paid separately per official NIELIT notification).',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months (3M academic duration + 3M bonus).',
      additionalAccessPolicy: '3 Months bonus online access beyond the 3-month (90 Days) academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,200/month × 2 installments = ₹2,400 (Combined Digital + Classroom: ₹2,999/-, 3M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'NIELIT Examination Fee: ₹600/- Extra, paid separately per official NIELIT notification.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze(['NIELIT CCC Exam Preparation']),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered CCC (Course on Computer Concepts + Digital Skills + AI) – Empower Educare',
      description:
        '3 Months (90 Days) AI Powered CCC with 6 Months Online Access (₹599/- Online One-Time; NIELIT Exam Fee ₹600/- Extra) and Optional Varanasi Classroom Training.',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference: 'Owner-Verified Official Course 05 Specification (AI Powered CCC)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 6. AI Powered DCA — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-06',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 6,
    name: 'AI Powered DCA (Diploma in Computer Applications)',
    fullForm: 'Diploma in Computer Applications',
    slug: 'ai-powered-dca',
    legacySlugs: Object.freeze([]),
    category: null,
    level: 'Beginner',
    aiPowered: true,
    tagline: 'Diploma in Computer Applications with MS Office, Graphic Design, Cyber Safety & AI',
    shortDescription:
      '6 Months (180 Days) Diploma in Computer Applications with 9 Months total online access (6M + 3M bonus), ₹1,999/- one-time online fee, E-Books + Recorded Videos + PPTs, and 8 Integrated Projects & Capstone.',
    fullDescription:
      'AI Powered DCA (Diploma in Computer Applications) trains learners across Computer Fundamentals + Typing + AI Foundation, Microsoft Office + AI Productivity, Internet, Email, Cyber Safety & Digital Awareness, Graphic Designing + AI-Assisted Creativity (Photoshop + Canva), Personality Development + AI Communication, and Projects + Practical Work + AI Application (+ 8 Integrated Projects & Capstone).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 6,
      durationLabel: '6 Months (180 Days)',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Computer Fundamentals + Typing + AI Foundation',
          topics: ['Computer Fundamentals', 'Typing Practice', 'AI Foundation'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Microsoft Office + AI Productivity',
          topics: ['Microsoft Office Suite', 'AI Productivity'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Internet, Email, Cyber Safety & Digital Awareness',
          topics: ['Internet & Email', 'Cyber Safety & Digital Awareness'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Graphic Designing + AI-Assisted Creativity (Photoshop + Canva)',
          topics: ['Graphic Designing', 'Photoshop + Canva', 'AI-Assisted Creativity'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Personality Development + AI Communication',
          topics: ['Personality Development', 'AI Communication'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Projects + Practical Work + AI Application',
          topics: ['Integrated Projects', 'Practical Work', 'AI Application'],
          projectsAndAssignments: ['8 Integrated Projects & Capstone'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      projects: Object.freeze(['8 Integrated Projects & Capstone']),
      aiIntegrationSummary: Object.freeze([
        'AI Foundation, AI Productivity in MS Office, AI-Assisted Creativity (Photoshop + Canva), AI Communication & AI Application',
      ]),
      finalCapstone: 'Capstone Project (8 Integrated Projects & Capstone)',
      learningOutcomes: Object.freeze([]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 1999,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 6,
        installmentAmountInr: 1200,
        installmentCount: 4,
        totalClassroomFeeInr: 4800,
        combinedTotalInr: 6799,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,200/month × 4 installments = ₹4,800 (Combined: ₹6,799/-, 6M proposed duration).',
      }),
      paymentTerms: '₹1,999/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 9,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '9 Months Total Online Access (6M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      practicalLearningStructure: '8 Integrated Projects & Capstone across Office, Design (Photoshop + Canva), Cyber Safety & AI',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '8 Integrated Projects & Capstone',
      assessments: null,
      practicalExercises: null,
      finalPracticalExamination: 'Capstone Project',
      certificationRequirements: Object.freeze([]),
      certificateEligibility: null,
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 9 Months (6M academic duration + 3M bonus).',
      additionalAccessPolicy: '3 Months bonus online access beyond the 6-month (180 Days) academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,200/month × 4 installments = ₹4,800 (Combined: ₹6,799/-, 6M proposed duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions: null,
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze(['Personality Development + AI Communication']),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered DCA (Diploma in Computer Applications) – Empower Educare',
      description:
        '6 Months (180 Days) AI Powered DCA with 9 Months Online Access (₹1,999/- Online One-Time) and Optional Varanasi Classroom Training (₹1,200/month × 4 installments).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference: 'Owner-Verified Official Course 06 Specification (AI Powered DCA)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 7. AI Powered Excel Expert — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-07',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 7,
    name: 'AI Powered Excel Expert',
    fullForm:
      'Advanced Excel + MIS Reporting + Data Analysis + Dashboard + Automation + AI',
    slug: 'excel-expert',
    legacySlugs: Object.freeze(['ai-powered-excel-expert', 'excel-essential-to-ultimate']),
    category: null,
    level: 'Intermediate',
    aiPowered: true,
    tagline:
      'From Excel Learner to AI-Enabled Professional — Advanced Excel + MIS Reporting + Data Analysis + Dashboard + Automation + AI',
    shortDescription:
      '3 Months (90 Days) Advanced Excel, MIS Reporting, Financial Modelling, Power Query/Power Pivot (DAX & Macro Recording), Dashboards & AI program with 6 Months total online access (3M + 3M bonus), ₹2,499/- one-time online fee, optional Varanasi classroom training, and 6 Projects & Business Intelligence Workbook Capstone.',
    fullDescription:
      'AI Powered Excel Expert takes learners from Excel Fundamentals & Data Operations to AI-Enabled BI and Automation across 6 structured modules: Excel Fundamentals & Data Operations, Data Handling & Excel Functions, Advanced Formulas & Data Analysis (PMT, PV, FV, NPV, IRR, EMI), MIS, Dashboards & Financial Modelling (Pivot Tables, Slicers, What-If, Goal Seek, Solver), Power Query, Power Pivot & Automation (DAX & Macro Recording), and AI, Productivity & Project Work (+ 6 Projects & Business Intelligence Workbook Capstone).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months (90 Days)',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Excel Fundamentals & Data Operations',
          topics: ['Excel Fundamentals', 'Workbook & Data Operations'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Data Handling & Excel Functions',
          topics: ['Structured Data Handling', 'Core & Analytical Excel Functions'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Advanced Formulas & Data Analysis',
          topics: [
            'PMT, PV, FV, NPV, IRR, EMI Financial Functions',
            'Advanced Lookup, Logical & Analytical Formulas',
          ],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'MIS, Dashboards & Financial Modelling',
          topics: [
            'Pivot Tables & Slicers',
            'What-If Analysis, Goal Seek & Solver',
            'MIS Reporting & Interactive Dashboards',
          ],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Power Query, Power Pivot & Automation',
          topics: [
            'Power Query Data Transformation',
            'Power Pivot & DAX',
            'Macro Recording & Workflow Automation',
          ],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'AI, Productivity & Project Work',
          topics: ['AI-Assisted Spreadsheet Productivity', 'Applied Project Work'],
          projectsAndAssignments: ['6 Projects & Business Intelligence Workbook Capstone'],
          aiIntegration: ['AI-assisted formula generation, data insights & MIS reporting'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      projects: Object.freeze(['6 Projects & Business Intelligence Workbook Capstone']),
      aiIntegrationSummary: Object.freeze([
        'AI-enabled formula generation, MIS summarization, and spreadsheet productivity workflows',
      ]),
      finalCapstone: 'Business Intelligence Workbook Capstone (6 Projects)',
      learningOutcomes: Object.freeze([
        'Build dynamic financial models using PMT, PV, FV, NPV, IRR, and EMI functions',
        'Design executive MIS dashboards with Pivot Tables, Slicers, What-If Analysis, Goal Seek, and Solver',
        'Automate reporting pipelines with Power Query, Power Pivot (DAX), Macro Recording, and AI tools',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 2499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1000,
        installmentCount: 3,
        totalClassroomFeeInr: 3000,
        combinedTotalInr: 5499,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,000/month × 3 installments = ₹3,000 (Combined: ₹5,499/-, 3M duration).',
      }),
      paymentTerms: '₹2,499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months Total Online Access (3M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      practicalLearningStructure: '6 Projects & Business Intelligence Workbook Capstone',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '6 Projects & Business Intelligence Workbook Capstone',
      assessments: null,
      practicalExercises: '6 Practical Spreadsheet & Dashboard Projects',
      finalPracticalExamination: 'Business Intelligence Workbook Capstone',
      certificationRequirements: Object.freeze([
        'Completion of compulsory practical projects & Business Intelligence Workbook Capstone',
      ]),
      certificateEligibility: 'AI Powered Excel Expert Certificate',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months (3M academic duration + 3M bonus).',
      additionalAccessPolicy:
        '3 Months bonus online access beyond the 3-month (90 Days) academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,000/month × 3 installments = ₹3,000 (Combined: ₹5,499/-, 3M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions: 'Certificate awarded: AI Powered Excel Expert Certificate.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze(['MIS Reporting, Data Analysis & Financial Modelling Readiness']),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered Excel Expert – Empower Educare',
      description:
        '3 Months (90 Days) AI Powered Excel Expert with 6 Months Online Access (₹2,499/- Online One-Time) and Optional Varanasi Classroom Training (₹1,000/month × 3 installments).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference: 'Owner-Verified Official Course 07 Specification (AI Powered Excel Expert)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 8. AI Powered MS Office Expert — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-08',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 8,
    name: 'AI Powered MS Office Expert',
    fullForm: 'Microsoft Office + AI + Digital Productivity',
    slug: 'office-expert',
    legacySlugs: Object.freeze(['ai-powered-ms-office-expert']),
    category: null,
    level: 'Beginner',
    aiPowered: true,
    tagline:
      'Microsoft Office + AI + Digital Productivity — From Basic Computer User to AI-Enabled Office Professional',
    shortDescription:
      '3 Months (90 Days) Microsoft Office + AI + Digital Productivity program with 6 Months total online access (3M + 3M bonus), ₹1,499/- one-time online fee, optional Varanasi classroom training, and 5 Projects & Complete Office Workflow Capstone.',
    fullDescription:
      'AI Powered MS Office Expert transforms learners from basic computer users into AI-enabled office professionals across 6 structured modules: Computer Basics + Digital Workplace + AI Foundation, Microsoft Word Expert + AI (Mail Merge, Track Changes), Microsoft Excel Expert + AI (Lookups, Pivot Tables, Goal Seek), PowerPoint Expert + AI (Slide Master, Multimedia, Animations), Microsoft Outlook Expert + AI (Email Rules, Calendar, Meetings, Tasks, Contacts), and AI + Office Productivity + Project Work (+ 5 Projects & Complete Office Workflow Capstone).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months (90 Days)',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Computer Basics + Digital Workplace + AI Foundation',
          topics: ['Computer Basics', 'Digital Workplace Workflows', 'AI Foundation'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Microsoft Word Expert + AI',
          topics: ['Mail Merge', 'Track Changes & Document Review', 'AI-Assisted Documentation'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Microsoft Excel Expert + AI',
          topics: ['Lookups', 'Pivot Tables', 'Goal Seek', 'AI Spreadsheet Workflows'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'PowerPoint Expert + AI',
          topics: ['Slide Master', 'Multimedia Integration', 'Animations & Executive Decks'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Microsoft Outlook Expert + AI',
          topics: ['Email Rules', 'Calendar', 'Meetings', 'Tasks', 'Contacts'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'AI + Office Productivity + Project Work',
          topics: ['Integrated AI Office Workflows', 'Applied Project Work'],
          projectsAndAssignments: ['5 Projects & Complete Office Workflow Capstone'],
          aiIntegration: ['AI productivity integration across Word, Excel, PowerPoint & Outlook'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      projects: Object.freeze(['5 Projects & Complete Office Workflow Capstone']),
      aiIntegrationSummary: Object.freeze([
        'AI productivity workflows embedded across Word, Excel, PowerPoint, Outlook & Digital Workplace',
      ]),
      finalCapstone: 'Complete Office Workflow Capstone (5 Projects)',
      learningOutcomes: Object.freeze([
        'Author complex business documents in MS Word with Mail Merge, Track Changes, and AI assistance',
        'Analyze workplace datasets in MS Excel using Lookups, Pivot Tables, and Goal Seek',
        'Deliver executive presentations in PowerPoint and automate workplace communication via MS Outlook',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 1499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1000,
        installmentCount: 3,
        totalClassroomFeeInr: 3000,
        combinedTotalInr: 4499,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,000/month × 3 installments = ₹3,000 (Combined: ₹4,499/-, 3M duration).',
      }),
      paymentTerms: '₹1,499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months Total Online Access (3M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      practicalLearningStructure: '5 Projects & Complete Office Workflow Capstone',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '5 Projects & Complete Office Workflow Capstone',
      assessments: null,
      practicalExercises: '5 Practical Office Productivity Projects',
      finalPracticalExamination: 'Complete Office Workflow Capstone',
      certificationRequirements: Object.freeze([
        'Completion of compulsory practical projects & Complete Office Workflow Capstone',
      ]),
      certificateEligibility: 'AI Powered MS Office Expert Certificate',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months (3M academic duration + 3M bonus).',
      additionalAccessPolicy:
        '3 Months bonus online access beyond the 3-month (90 Days) academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,000/month × 3 installments = ₹3,000 (Combined: ₹4,499/-, 3M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: AI Powered MS Office Expert Certificate.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze(['Office Automation & AI Workplace Productivity Readiness']),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered MS Office Expert – Empower Educare',
      description:
        '3 Months (90 Days) AI Powered MS Office Expert with 6 Months Online Access (₹1,499/- Online One-Time) and Optional Varanasi Classroom Training (₹1,000/month × 3 installments).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 08 Specification (AI Powered MS Office Expert)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 9. AI Powered TallyPrime BasicPro — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-09',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 9,
    name: 'AI Powered TallyPrime BasicPro',
    fullForm: '90 Days Practical Accountant Program — Accounting + TallyPrime + GST + Inventory + AI',
    slug: 'tallyprime-basic-pro',
    legacySlugs: Object.freeze([
      'ai-powered-tallyprime-basicpro',
      'ai-powered-tallyprime-basic-pro',
    ]),
    category: null,
    level: 'Intermediate',
    aiPowered: true,
    tagline:
      '90 Days Practical Accountant Program — Accounting + TallyPrime + GST + Inventory + AI',
    shortDescription:
      '3 Months (90 Days) Practical Accountant Program covering Accounting, TallyPrime, Basic & Advanced Inventory, Banking/BRS, GST, Data Security & Reports + AI with 6 Months total online access (3M + 3M bonus), ₹1,499/- one-time online fee, and 6 Projects & Practical Business Accounting Capstone.',
    fullDescription:
      'AI Powered TallyPrime BasicPro delivers a complete 90-day practical accountant curriculum across 6 structured modules: Accounting Fundamentals + TallyPrime Basics, Advanced Accounting with TallyPrime, Basic Inventory Management, Advanced Inventory Management (Godowns, Price Lists, Batches, Expiry, Reorder Levels), Advanced TallyPrime Features (Banking, BRS, Cheque Printing, Backup/Restore), and GST, Data Security & Reports (+ 6 Projects & Practical Business Accounting Capstone).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months (90 Days)',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Accounting Fundamentals + TallyPrime Basics',
          topics: ['Accounting Fundamentals', 'TallyPrime Basics'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Advanced Accounting with TallyPrime',
          topics: ['Advanced Accounting Workflows in TallyPrime'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Basic Inventory Management',
          topics: ['Stock Groups, Categories, Units & Basic Inventory Vouchers'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Advanced Inventory Management',
          topics: ['Godowns', 'Price Lists', 'Batches', 'Expiry', 'Reorder Levels'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Advanced TallyPrime Features',
          topics: ['Banking', 'BRS', 'Cheque Printing', 'Backup/Restore'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'GST, Data Security & Reports',
          topics: ['GST Vouchers & Compliance', 'Data Security', 'Financial & MIS Reports'],
          projectsAndAssignments: ['6 Projects & Practical Business Accounting Capstone'],
          aiIntegration: ['AI-assisted accounting & reporting workflows'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      projects: Object.freeze(['6 Projects & Practical Business Accounting Capstone']),
      aiIntegrationSummary: Object.freeze([
        'AI workflows integrated with practical TallyPrime accounting, inventory & GST reporting',
      ]),
      finalCapstone: 'Practical Business Accounting Capstone (6 Projects)',
      learningOutcomes: Object.freeze([
        'Manage complete business accounts and advanced inventory (Godowns, Price Lists, Batches, Expiry, Reorder Levels)',
        'Execute Banking, BRS, Cheque Printing, Backup/Restore, GST entries, and Data Security controls',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 1499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1200,
        installmentCount: 3,
        totalClassroomFeeInr: 3600,
        combinedTotalInr: 5099,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,200/month × 3 installments = ₹3,600 (Combined: ₹5,099/-, 3M duration).',
      }),
      paymentTerms: '₹1,499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months Total Online Access (3M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      practicalLearningStructure: '6 Projects & Practical Business Accounting Capstone',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '6 Projects & Practical Business Accounting Capstone',
      assessments: null,
      practicalExercises: '6 Practical TallyPrime Accounting & Inventory Projects',
      finalPracticalExamination: 'Practical Business Accounting Capstone',
      certificationRequirements: Object.freeze([
        'Completion of compulsory practical projects & Practical Business Accounting Capstone',
      ]),
      certificateEligibility: 'AI Powered TallyPrime BasicPro Certificate',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months (3M academic duration + 3M bonus).',
      additionalAccessPolicy:
        '3 Months bonus online access beyond the 3-month (90 Days) academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,200/month × 3 installments = ₹3,600 (Combined: ₹5,099/-, 3M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: AI Powered TallyPrime BasicPro Certificate.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze(['90 Days Practical Accountant Job-Readiness']),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered TallyPrime BasicPro – Empower Educare',
      description:
        '3 Months (90 Days) AI Powered TallyPrime BasicPro with 6 Months Online Access (₹1,499/- Online One-Time) and Optional Varanasi Classroom Training (₹1,200/month × 3 installments).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 09 Specification (AI Powered TallyPrime BasicPro)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 10. AI Powered TallyPrime Essentials — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-10',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 10,
    name: 'AI Powered TallyPrime Essentials',
    fullForm: 'Beginner to AI-Enabled TallyPrime Accounting Program',
    slug: 'ai-powered-tallyprime-essentials',
    legacySlugs: Object.freeze([]),
    category: null,
    level: 'Beginner',
    aiPowered: true,
    tagline: 'From Accounting Beginner to AI-Enabled TallyPrime User',
    shortDescription:
      '45 Days foundational TallyPrime program (Chapters C-1 to C-12) with 90 Days total online access (45D + 45D bonus), ₹499/- one-time online fee, optional Varanasi classroom training, E-Books + PPTs + Videos, and TallyPrime Essentials Certificate + Marksheet.',
    fullDescription:
      'AI Powered TallyPrime Essentials guides beginners through Chapters C-1 to C-12 across 6 structured modules: Basic Accounting & Introduction to TallyPrime (C-1, C-2), Working with TallyPrime, Groups & Ledgers (C-3, C-4, C-5), How to Work in TallyPrime & Voucher Types (C-6, C-7), Practical Assignment: Service Organisation (C-8), Inventory Creation & Trading Organisation Assignment (C-9, C-10), and Backup, Restore, Shortcut Keys & AI-Assisted Productivity (C-11, C-12) (+ 6 Projects & Integrated Practical Evaluation).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 1.5,
      durationLabel: '45 Days',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Basic Accounting & Introduction to TallyPrime (C-1, C-2)',
          topics: ['Chapter C-1: Basic Accounting', 'Chapter C-2: Introduction to TallyPrime'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Working with TallyPrime, Groups & Ledgers (C-3, C-4, C-5)',
          topics: [
            'Chapter C-3: Working with TallyPrime',
            'Chapter C-4 & C-5: Groups & Ledgers',
          ],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'How to Work in TallyPrime & Voucher Types (C-6, C-7)',
          topics: [
            'Chapter C-6: How to Work in TallyPrime',
            'Chapter C-7: Voucher Types',
          ],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Practical Assignment: Service Organisation (C-8)',
          topics: ['Chapter C-8: Practical Assignment — Service Organisation'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Inventory Creation & Trading Organisation Assignment (C-9, C-10)',
          topics: [
            'Chapter C-9: Inventory Creation',
            'Chapter C-10: Trading Organisation Assignment',
          ],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Backup, Restore, Shortcut Keys & AI-Assisted Productivity (C-11, C-12)',
          topics: [
            'Chapter C-11: Backup, Restore & Shortcut Keys',
            'Chapter C-12: AI-Assisted Productivity',
          ],
          projectsAndAssignments: ['6 Projects & Integrated Practical Evaluation'],
          aiIntegration: ['Chapter C-12: AI-Assisted Productivity in TallyPrime'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Books + PPTs + Videos', 'Chapters C-1 to C-12']),
      projects: Object.freeze(['6 Projects & Integrated Practical Evaluation']),
      aiIntegrationSummary: Object.freeze([
        'Chapter C-12 integrates AI-Assisted Productivity alongside core TallyPrime workflows',
      ]),
      finalCapstone: 'Integrated Practical Evaluation (6 Projects)',
      learningOutcomes: Object.freeze([
        'Record service and trading organisation accounts independently in TallyPrime',
        'Configure groups, ledgers, voucher types, inventory masters, backup/restore, and AI productivity helpers',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 1,
        installmentAmountInr: 1200,
        installmentCount: 1,
        totalClassroomFeeInr: 1200,
        combinedTotalInr: 1699,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,200/month × 1 installment = ₹1,200 (Combined: ₹1,699/-, 45D/1M duration).',
      }),
      paymentTerms: '₹499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 3,
      additionalAccessMonths: 1.5,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '90 Days Total Online Access (45D + 45D bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Books + PPTs + Videos (Chapters C-1 to C-12)']),
      practicalLearningStructure: '6 Projects & Integrated Practical Evaluation',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '6 Projects & Integrated Practical Evaluation',
      assessments: 'Integrated Practical Evaluation',
      practicalExercises: 'Service & Trading Organisation Practical Assignments (C-8 & C-10)',
      finalPracticalExamination: 'Integrated Practical Evaluation',
      certificationRequirements: Object.freeze([
        'Completion of Chapters C-1 to C-12 projects & Integrated Practical Evaluation',
      ]),
      certificateEligibility: 'TallyPrime Essentials Certificate + Marksheet',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 90 Days (45D academic duration + 45D bonus).',
      additionalAccessPolicy: '45 Days bonus online access beyond the 45-day academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,200/month × 1 installment = ₹1,200 (Combined: ₹1,699/-, 45D/1M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: TallyPrime Essentials Certificate + Marksheet.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze(['Foundational TallyPrime Operator Readiness']),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered TallyPrime Essentials – Empower Educare',
      description:
        '45 Days AI Powered TallyPrime Essentials (Chapters C-1 to C-12) with 90 Days Online Access (₹499/- Online One-Time) and Optional Varanasi Classroom Training (₹1,200 × 1).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 10 Specification (AI Powered TallyPrime Essentials)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 11. AI Powered TallyPrime Taxation Expert — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-11',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 11,
    name: 'AI Powered TallyPrime Taxation Expert',
    fullForm: 'GST, TDS, Reconciliation, E-Way Bill & TallyPrime',
    slug: 'ai-powered-tallyprime-taxation-expert',
    legacySlugs: Object.freeze([]),
    category: null,
    level: 'Intermediate',
    aiPowered: true,
    tagline:
      'AI-Enabled Professional Job-Ready Taxation Program — GST, TDS, Reconciliation, E-Way Bill & TallyPrime',
    shortDescription:
      '2 Months job-ready GST & TDS taxation specialization in TallyPrime (ITC, RCM, GSTR-1/2A/3B reconciliation, E-Way Bill, TDS transactions, Form 16A, Challan & Exception Reports) with 4 Months total online access (2M + 2M bonus), ₹999/- one-time online fee, and 5 Projects.',
    fullDescription:
      'AI Powered TallyPrime Taxation Expert trains learners across 6 taxation-focused modules: GST Fundamentals, GST Configuration & Transactions in TallyPrime (ITC & RCM), GST Reconciliation, Returns (GSTR-1/2A/3B) & E-Way Bill, TDS Fundamentals & TallyPrime Configuration, TDS Transactions & Returns, and TDS Reports in TallyPrime (Form 16A, Challan, Exception Reports) (+ 5 Projects).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 2,
      durationLabel: '2 Months',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'GST Fundamentals',
          topics: ['GST Framework, Rates, Registration & Supply Rules'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'GST Configuration & Transactions in TallyPrime',
          topics: [
            'GST Configuration in TallyPrime',
            'Input Tax Credit (ITC)',
            'Reverse Charge Mechanism (RCM)',
          ],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'GST Reconciliation, Returns (GSTR-1/2A/3B) & E-Way Bill',
          topics: ['GSTR-1, GSTR-2A & GSTR-3B Reconciliation', 'Returns Preparation', 'E-Way Bill'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'TDS Fundamentals & TallyPrime Configuration',
          topics: ['TDS Sections & Thresholds', 'TDS Configuration in TallyPrime'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'TDS Transactions & Returns',
          topics: ['TDS Deduction & Payment Vouchers', 'TDS Returns Workflow'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'TDS Reports in TallyPrime',
          topics: ['Form 16A', 'TDS Challan', 'Exception Reports'],
          projectsAndAssignments: ['5 Projects'],
          aiIntegration: ['AI-assisted GST/TDS compliance & exception review'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      projects: Object.freeze(['5 Projects']),
      aiIntegrationSummary: Object.freeze([
        'AI-enabled GST reconciliation checks, TDS compliance verification & taxation productivity',
      ]),
      finalCapstone: '5 Applied GST & TDS Compliance Projects',
      learningOutcomes: Object.freeze([
        'Configure GST & TDS masters cleanly in TallyPrime including ITC and RCM treatment',
        'Reconcile GSTR-1/2A/3B, generate E-Way Bills, and verify Form 16A, Challans & TDS Exception Reports',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 999,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 2,
        installmentAmountInr: 1200,
        installmentCount: 2,
        totalClassroomFeeInr: 2400,
        combinedTotalInr: 3399,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,200/month × 2 installments = ₹2,400 (Combined: ₹3,399/-, 2M duration).',
      }),
      paymentTerms: '₹999/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 4,
      additionalAccessMonths: 2,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '4 Months Total Online Access (2M + 2M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Books + Recorded Videos + PPTs']),
      practicalLearningStructure: '5 Applied GST & TDS Projects in TallyPrime',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '5 Projects',
      assessments: null,
      practicalExercises: '5 Practical GST, E-Way Bill & TDS Reconciliation Projects',
      finalPracticalExamination: null,
      certificationRequirements: Object.freeze([
        'Completion of compulsory taxation practical exercises & 5 Projects',
      ]),
      certificateEligibility: 'AI Powered TallyPrime Taxation Expert Certificate',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 4 Months (2M academic duration + 2M bonus).',
      additionalAccessPolicy: '2 Months bonus online access beyond the 2-month academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,200/month × 2 installments = ₹2,400 (Combined: ₹3,399/-, 2M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: AI Powered TallyPrime Taxation Expert Certificate.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze(['Job-Ready GST & TDS Taxation Executive Readiness']),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered TallyPrime Taxation Expert – Empower Educare',
      description:
        '2 Months AI Powered TallyPrime Taxation Expert (GST, TDS, GSTR-1/2A/3B, E-Way Bill) with 4 Months Online Access (₹999/- Online One-Time) and Optional Varanasi Classroom Training.',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 11 Specification (AI Powered TallyPrime Taxation Expert)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 12. AI Powered TallyPrime Ultimate — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-12',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 12,
    name: 'AI Powered TallyPrime Ultimate',
    fullForm:
      'Advanced Professional Accounting with TallyPrime, GST, TDS, Payroll, Inventory, Data Security, MIS & AI',
    slug: 'tallyprime-ultimate',
    legacySlugs: Object.freeze(['ai-powered-tallyprime-ultimate']),
    category: null,
    level: 'Advanced',
    aiPowered: true,
    tagline:
      'Advanced Professional Accounting with TallyPrime, GST, TDS, Payroll, Inventory, Data Security, MIS & AI',
    shortDescription:
      '6 Months flagship TallyPrime program across 2 Learning Volumes & 6 Modules (Accounting, Inventory/Cost Centres/Budgets, Interest/Forex/Banking/BRS/XML/Manufacturing, Payroll PF/ESI/Payslips, TallyAudit/TallyVault/Automation, and GST + TDS) with 9 Months total online access (6M + 3M bonus) and ₹2,999/- one-time online fee.',
    fullDescription:
      'AI Powered TallyPrime Ultimate (2 Learning Volumes) delivers end-to-end mastery across 6 comprehensive modules: Accounting Fundamentals + TallyPrime Introduction, Advanced Accounting + Inventory Management (Bill-wise, Cost Centres, Budgets, Scenarios), Advanced TallyPrime Features (Interest Calculation, Forex/Multi-Currency, Banking/BRS, XML Import/Export, Manufacturing), Payroll Management (PF, ESI, Payslips), Data Security & Integration (TallyAudit, TallyVault, User Access Roles, Automation), and GST + TDS in TallyPrime (+ 6 Projects & Complete Business Accounting Capstone).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 6,
      durationLabel: '6 Months',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Accounting Fundamentals + TallyPrime Introduction',
          durationNote: '2 Learning Volumes',
          topics: ['Accounting Fundamentals', 'TallyPrime Architecture & Setup'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Advanced Accounting + Inventory Management',
          topics: ['Bill-wise Accounting', 'Cost Centres', 'Budgets', 'Scenarios'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Advanced TallyPrime Features',
          topics: [
            'Interest Calculation',
            'Forex / Multi-Currency',
            'Banking & BRS',
            'XML Import/Export',
            'Manufacturing Vouchers',
          ],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Payroll Management',
          topics: ['Provident Fund (PF)', 'Employee State Insurance (ESI)', 'Payslips'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Data Security & Integration',
          topics: ['TallyAudit', 'TallyVault', 'User Access Roles', 'Automation'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'GST + TDS in TallyPrime',
          topics: ['Complete GST Compliance in TallyPrime', 'TDS Accounting & Returns in TallyPrime'],
          projectsAndAssignments: ['6 Projects & Complete Business Accounting Capstone'],
          aiIntegration: ['AI-assisted accounting audit, MIS analysis & workflow automation'],
        }),
      ]),
      practicalTraining: Object.freeze(['E-Books + Videos + PPTs (2 Learning Volumes)']),
      projects: Object.freeze(['6 Projects & Complete Business Accounting Capstone']),
      aiIntegrationSummary: Object.freeze([
        'AI-assisted accounting workflows, MIS reporting, and automation across 2 Learning Volumes',
      ]),
      finalCapstone: 'Complete Business Accounting Capstone (6 Projects)',
      learningOutcomes: Object.freeze([
        'Manage advanced accounting, cost centres, budgets, scenarios, manufacturing, forex, and BRS in TallyPrime',
        'Process statutory Payroll (PF, ESI, Payslips), GST, TDS, and enforce TallyAudit & TallyVault security',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 2999,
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
          'Optional Varanasi Classroom: ₹1,500/month × 4 installments = ₹6,000 (Combined: ₹8,999/-, 6M duration).',
      }),
      paymentTerms: '₹2,999/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 9,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '9 Months Total Online Access (6M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze(['E-Books + Videos + PPTs (2 Learning Volumes)']),
      practicalLearningStructure: '6 Projects & Complete Business Accounting Capstone',
      recordedVideos: true,
      ebooksReadOnly: true,
      pptsReadOnly: true,
      assignments: '6 Projects & Complete Business Accounting Capstone',
      assessments: null,
      practicalExercises: '6 Comprehensive TallyPrime Business Accounting Projects',
      finalPracticalExamination: 'Complete Business Accounting Capstone',
      certificationRequirements: Object.freeze([
        'Completion of compulsory practical projects & Complete Business Accounting Capstone',
      ]),
      certificateEligibility: 'AI Powered TallyPrime Ultimate Certificate',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 9 Months (6M academic duration + 3M bonus).',
      additionalAccessPolicy: '3 Months bonus online access beyond the 6-month academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,500/month × 4 installments = ₹6,000 (Combined: ₹8,999/-, 6M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: AI Powered TallyPrime Ultimate Certificate.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([
        'Senior Accounting, Payroll, Data Security, GST & TDS Executive Readiness',
      ]),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI Powered TallyPrime Ultimate – Empower Educare',
      description:
        '6 Months AI Powered TallyPrime Ultimate (2 Learning Volumes, 6 Modules) with 9 Months Online Access (₹2,999/- Online One-Time) and Optional Varanasi Classroom Training (₹1,500/month × 4).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 12 Specification (AI Powered TallyPrime Ultimate)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 13. AI-Powered Career Counselor — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-13',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 13,
    name: 'AI-Powered Career Counselor',
    fullForm: 'Career Guidance Skills & Student Counselling Training',
    slug: 'ai-powered-career-counselor',
    legacySlugs: Object.freeze([]),
    category: null,
    level: 'Intermediate',
    aiPowered: true,
    tagline:
      'Career Guidance Skills & Student Counselling Training — Guide Careers. Empower People. Build Futures.',
    shortDescription:
      '3 Months career counselling & AI-enabled guidance program with 6 Months total online access (3M + 3M bonus), ₹499/- one-time online fee, optional Varanasi classroom training (₹1,500/month × 3 installments = ₹4,500), 6 Career Counselling E-Books + PPT Study Materials (Recorded Video Lectures: Not Included), 5 Case Studies & 6 Projects.',
    fullDescription:
      'AI-Powered Career Counselor trains learners across 6 structured modules: Foundations of Career Counselling, Career Assessment and Guidance Techniques, Career Options and Industry Insights, Counselling Techniques & Soft Skills Development, Practical Training & Case Studies (5 Case Studies), and Internship, Certification & Career as a Counselor (+ 6 Projects). Includes 6 Career Counselling E-Books + PPT Study Materials (Recorded Video Lectures: Not Included).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Foundations of Career Counselling',
          topics: ['Foundations & Ethics of Career Counselling'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Career Assessment and Guidance Techniques',
          topics: ['Psychometric & Aptitude Assessment', 'Structured Guidance Techniques'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Career Options and Industry Insights',
          topics: ['Emerging & Traditional Career Pathways', 'Industry Insights'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Counselling Techniques & Soft Skills Development',
          topics: ['Active Listening & Counselling Frameworks', 'Soft Skills Development'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Practical Training & Case Studies (5 Case Studies)',
          topics: ['5 Real-World Career Counselling Case Studies', 'Guided Practical Training'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Internship, Certification & Career as a Counselor',
          topics: ['Internship Readiness', 'Building a Practice & Career as a Counselor'],
          projectsAndAssignments: ['6 Projects'],
          aiIntegration: ['AI-assisted career mapping & industry research workflows'],
        }),
      ]),
      practicalTraining: Object.freeze([
        '6 Career Counselling E-Books + PPT Study Materials (Recorded Video Lectures: Not Included)',
        '5 Case Studies',
      ]),
      projects: Object.freeze(['6 Projects & 5 Case Studies']),
      aiIntegrationSummary: Object.freeze([
        'AI-assisted career exploration, skill gap mapping, and counselling documentation',
      ]),
      finalCapstone: '5 Case Studies + 6 Career Counselling Projects',
      learningOutcomes: Object.freeze([
        'Conduct structured student & career assessments using proven counselling frameworks',
        'Guide learners across multi-industry career pathways with 5 real-world case studies and 6 projects',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1500,
        installmentCount: 3,
        totalClassroomFeeInr: 4500,
        combinedTotalInr: 4999,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,500/month × 3 installments = ₹4,500 (Combined: ₹4,999/-, 3M duration).',
      }),
      paymentTerms: '₹499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months Total Online Access (3M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([
        '6 Career Counselling E-Books + PPT Study Materials',
        'Recorded Video Lectures: Not Included',
      ]),
      practicalLearningStructure: '5 Case Studies + 6 Projects',
      recordedVideos: 'Not Included',
      ebooksReadOnly: '6 Career Counselling E-Books (Read-Only Online)',
      pptsReadOnly: 'PPT Study Materials (Read-Only Online)',
      assignments: '6 Projects',
      assessments: null,
      practicalExercises: '5 Case Studies & 6 Counselling Projects',
      finalPracticalExamination: 'Internship & Counselling Case Study Evaluation',
      certificationRequirements: Object.freeze([
        'Completion of 5 Case Studies and 6 Practical Projects',
      ]),
      certificateEligibility: 'Certificate in Career Counselor',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months (3M academic duration + 3M bonus).',
      additionalAccessPolicy: '3 Months bonus online access beyond the 3-month academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,500/month × 3 installments = ₹4,500 (Combined: ₹4,999/-, 3M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: Certificate in Career Counselor.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([
        'Student Counselling, Career Guidance & Internship Readiness',
      ]),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI-Powered Career Counselor – Empower Educare',
      description:
        '3 Months AI-Powered Career Counselor with 6 Months Online Access (₹499/- Online One-Time), 6 E-Books + PPT Study Materials (Recorded Video Lectures: Not Included), and Optional Varanasi Classroom Training (₹1,500/month × 3).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 13 Specification (AI-Powered Career Counselor)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 14. Digital Detox — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-14',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 14,
    name: 'Digital Detox',
    fullForm: 'Lifestyle Wellness & Self-Management Program',
    slug: 'digital-detox',
    legacySlugs: Object.freeze(['ai-powered-digital-detox']),
    category: null,
    level: 'Beginner',
    aiPowered: false,
    tagline:
      'Lifestyle Wellness & Self-Management Program — Unplug to Reconnect with Life. Build a Healthier Digital Lifestyle.',
    shortDescription:
      '3 Months (90 Days) lifestyle wellness & self-management program with 6 Months total online access (3M + 3M bonus), ₹499/- one-time online fee, optional Varanasi classroom training (₹1,500/month × 3 installments = ₹4,500), 5 Original Digital Detox E-Books + Self-Assessment Worksheets & Reflection Journals (Recorded Video Lectures: Not Included), and 5 Projects & Portfolio.',
    fullDescription:
      'Digital Detox is a 3 Months (90 Days) Lifestyle Wellness & Self-Management Program structured across 6 modules: Digital Awareness & Acceptance (Dopamine Loop & FOMO), Digital Wellbeing & Personal Detox Planning (24-Hr Detox Challenge), Emotional Awareness, Mindfulness & Self-Control, Building a Healthy Daily Routine, Mindful Technology Use & Sustainable Lifestyle, and Personal Digital Wellbeing Plan & Habit Maintenance (+ 5 Projects & Portfolio). Educational completion recognition only (non-medical/non-clinical).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months (90 Days)',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Digital Awareness & Acceptance',
          topics: ['Dopamine Loop & Attention Habits', 'FOMO (Fear of Missing Out)'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Digital Wellbeing & Personal Detox Planning',
          topics: ['24-Hr Detox Challenge', 'Personal Digital Detox Planning'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Emotional Awareness, Mindfulness & Self-Control',
          topics: ['Emotional Awareness', 'Mindfulness & Self-Control Techniques'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Building a Healthy Daily Routine',
          topics: ['Healthy Daily Routine Architecture', 'Screen-Free Focus Blocks'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Mindful Technology Use & Sustainable Lifestyle',
          topics: ['Mindful Technology Use', 'Sustainable Digital Lifestyle Practices'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Personal Digital Wellbeing Plan & Habit Maintenance',
          topics: ['Long-Term Habit Maintenance', 'Personal Digital Wellbeing Plan'],
          projectsAndAssignments: ['5 Projects & Portfolio'],
        }),
      ]),
      practicalTraining: Object.freeze([
        '5 Original Digital Detox E-Books + Self-Assessment Worksheets & Reflection Journals (Recorded Video Lectures: Not Included)',
      ]),
      projects: Object.freeze(['5 Projects & Portfolio']),
      aiIntegrationSummary: Object.freeze([]),
      finalCapstone: 'Personal Digital Wellbeing Plan & 5-Project Portfolio',
      learningOutcomes: Object.freeze([
        'Identify dopamine triggers and FOMO habits to restore mindful attention',
        'Complete a 24-Hr Detox Challenge and build a sustainable Personal Digital Wellbeing Plan',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1500,
        installmentCount: 3,
        totalClassroomFeeInr: 4500,
        combinedTotalInr: 4999,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,500/month × 3 installments = ₹4,500 (Combined: ₹4,999/-, 3M duration).',
      }),
      paymentTerms: '₹499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months Total Online Access (3M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([
        '5 Original Digital Detox E-Books + Self-Assessment Worksheets & Reflection Journals',
        'Recorded Video Lectures: Not Included',
      ]),
      practicalLearningStructure: '5 Projects & Portfolio + Self-Assessment Worksheets & Reflection Journals',
      recordedVideos: 'Not Included',
      ebooksReadOnly: '5 Original Digital Detox E-Books (Read-Only Online)',
      pptsReadOnly: 'Self-Assessment Worksheets & Reflection Journals (Read-Only Online)',
      assignments: '5 Projects & Portfolio',
      assessments: null,
      practicalExercises: '24-Hr Detox Challenge, Reflection Journals & 5 Projects',
      finalPracticalExamination: 'Personal Digital Wellbeing Plan Portfolio',
      certificationRequirements: Object.freeze([
        'Certificate in Digital Detox (educational completion recognition; non-medical/non-clinical program)',
      ]),
      certificateEligibility:
        'Certificate in Digital Detox (educational completion recognition; non-medical/non-clinical disclaimer)',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months (3M academic duration + 3M bonus).',
      additionalAccessPolicy:
        '3 Months bonus online access beyond the 3-month (90 Days) academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,500/month × 3 installments = ₹4,500 (Combined: ₹4,999/-, 3M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate in Digital Detox is an educational completion recognition and is strictly non-medical and non-clinical.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([
        'Personal Digital Wellbeing, Mindfulness & Lifestyle Self-Management',
      ]),
      placementDisclaimer:
        'Educational completion recognition only; this lifestyle wellness program is strictly non-medical and non-clinical.',
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'Digital Detox – Empower Educare',
      description:
        '3 Months (90 Days) Digital Detox Lifestyle Wellness & Self-Management Program with 6 Months Online Access (₹499/- Online One-Time), 5 Original E-Books + Worksheets (Recorded Video Lectures: Not Included), and Optional Varanasi Classroom Training.',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference: 'Owner-Verified Official Course 14 Specification (Digital Detox)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 15. AI-Powered Digital Marketing — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-15',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 15,
    name: 'AI-Powered Digital Marketing',
    fullForm: 'Digital Marketing, Branding, Advertising & AI Skills',
    slug: 'ai-powered-digital-marketing',
    legacySlugs: Object.freeze([]),
    category: null,
    level: 'Intermediate',
    aiPowered: true,
    tagline:
      'Digital Marketing, Branding, Advertising & AI Skills — Learn Digital Marketing. Build Brands. Grow Online.',
    shortDescription:
      '6 Months digital marketing, branding, advertising & AI skills program with 12 Months total online access (6M + 6M bonus), ₹499/- one-time online fee, optional Varanasi classroom training (₹1,850/month × 6 installments = ₹11,100), Structured Digital Marketing E-Books + PPT Study Materials (Recorded Video Lectures: Not Included), and 6 Projects & Growth Plan Capstone.',
    fullDescription:
      'AI-Powered Digital Marketing equips learners over 6 Months with practical skills across 6 comprehensive modules: Social Media Marketing & Advertising (Meta Ads), Digital Marketing & SEO Mastery (On-Page, Off-Page, Local SEO, Search Console, Analytics), Content Creation, Engagement & Growth Strategies (Canva, Reels/Shorts), PPC Performance Marketing & Monetization (Google Ads, CTR, CPC, ROAS, Affiliate), Personal & Business Branding, E-Book Publishing & Virtual Store Building, and Practical Assignments, Interview & Career Guidance + AI Tools (+ 6 Projects & Growth Plan Capstone).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 6,
      durationLabel: '6 Months',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Social Media Marketing & Advertising (Meta Ads)',
          topics: ['Social Media Strategy', 'Meta Ads Campaign Setup & Targeting'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Digital Marketing & SEO Mastery',
          topics: [
            'On-Page SEO & Off-Page SEO',
            'Local SEO',
            'Google Search Console & Analytics',
          ],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Content Creation, Engagement & Growth Strategies',
          topics: ['Canva Visual Design', 'Reels & Shorts Growth Strategies', 'Audience Engagement'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'PPC Performance Marketing & Monetization',
          topics: [
            'Google Ads & Paid Search',
            'CTR, CPC & ROAS Metrics',
            'Affiliate Monetization',
          ],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Personal & Business Branding, E-Book Publishing & Virtual Store Building',
          topics: [
            'Personal & Business Branding',
            'E-Book Publishing Workflows',
            'Virtual Store Building',
          ],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Practical Assignments, Interview & Career Guidance + AI Tools',
          topics: ['Interview & Career Guidance', 'AI Tools for Digital Marketing'],
          projectsAndAssignments: ['6 Projects & Growth Plan Capstone'],
          aiIntegration: ['AI tools for ad copy, SEO research, content workflows & analytics'],
        }),
      ]),
      practicalTraining: Object.freeze([
        'Structured Digital Marketing E-Books + PPT Study Materials (Recorded Video Lectures: Not Included)',
      ]),
      projects: Object.freeze(['6 Projects & Growth Plan Capstone']),
      aiIntegrationSummary: Object.freeze([
        'AI-enabled content workflows, SEO optimization, and performance marketing tools',
      ]),
      finalCapstone: 'Growth Plan Capstone (6 Projects)',
      learningOutcomes: Object.freeze([
        'Plan and analyze Meta Ads, Google Ads (CTR, CPC, ROAS), and complete On-Page/Off-Page/Local SEO',
        'Build digital brands, content pipelines, virtual stores, and a full Growth Plan Capstone',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 6,
        installmentAmountInr: 1850,
        installmentCount: 6,
        totalClassroomFeeInr: 11100,
        combinedTotalInr: 11599,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,850/month × 6 installments = ₹11,100 (Combined: ₹11,599/-, 6M duration).',
      }),
      paymentTerms: '₹499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 12,
      additionalAccessMonths: 6,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '12 Months Total Online Access (6M + 6M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([
        'Structured Digital Marketing E-Books + PPT Study Materials',
        'Recorded Video Lectures: Not Included',
      ]),
      practicalLearningStructure: '6 Projects & Growth Plan Capstone',
      recordedVideos: 'Not Included',
      ebooksReadOnly: 'Structured Digital Marketing E-Books (Read-Only Online)',
      pptsReadOnly: 'PPT Study Materials (Read-Only Online)',
      assignments: '6 Projects & Growth Plan Capstone',
      assessments: null,
      practicalExercises: '6 Practical Digital Marketing & Growth Projects',
      finalPracticalExamination: 'Growth Plan Capstone',
      certificationRequirements: Object.freeze([
        'Completion of 6 Practical Projects & Growth Plan Capstone',
      ]),
      certificateEligibility: 'AI-Powered Digital Marketing Certificate',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 12 Months (6M academic duration + 6M bonus).',
      additionalAccessPolicy: '6 Months bonus online access beyond the 6-month academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,850/month × 6 installments = ₹11,100 (Combined: ₹11,599/-, 6M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: AI-Powered Digital Marketing Certificate.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([
        'SEO, Social Media Marketing, Performance Ads & Digital Brand Growth Readiness',
      ]),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI-Powered Digital Marketing – Empower Educare',
      description:
        '6 Months AI-Powered Digital Marketing with 12 Months Online Access (₹499/- Online One-Time), Structured E-Books + PPT Study Materials (Recorded Video Lectures: Not Included), and Optional Varanasi Classroom Training (₹1,850/month × 6).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 15 Specification (AI-Powered Digital Marketing)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 16. Certificate in HR Management — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-16',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 16,
    name: 'Certificate in HR Management',
    fullForm: 'Human Resource Management & Workplace Skills Development Program',
    slug: 'certificate-in-hr-management',
    legacySlugs: Object.freeze(['ai-powered-hr-management']),
    category: null,
    level: 'Intermediate',
    aiPowered: false,
    tagline:
      'Human Resource Management & Workplace Skills Development Program — Manage People. Develop Talent. Build Better Workplaces.',
    shortDescription:
      '3 Months (90 Days) HR Management & workplace skills program covering 11 Chapters across 6 Modules with 6 Months total online access (3M + 3M bonus), ₹499/- one-time online fee, optional Varanasi classroom training (₹1,500/month × 6 installments = ₹9,000), 11 Structured HR E-Book Chapters + Chapter-wise PPTs (Recorded Video Lectures: Not Included), and 5 Projects & HR Operations Portfolio Capstone.',
    fullDescription:
      'Certificate in HR Management delivers 11 structured chapters across 6 modules: Introduction to HRM & Human Resource Planning & Job Analysis (Ch 1–2), Recruitment & Selection and Training & Development (Ch 3–4), Performance Management & Appraisal and Compensation & Benefits Management (Ch 5–6), Employee Relations & Industrial Relations and Legal Aspects in HRM (Ch 7–8: PF, ESI, Gratuity, POSH), HR in Digital Age (HRIS, ATS) and Emerging Trends & Global HRM (Ch 9–10), and HR Skills & Tools (Ch 11: Excel HR Trackers & Documentation) (+ 5 Projects & HR Operations Portfolio Capstone).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months (90 Days)',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Introduction to HRM & Human Resource Planning & Job Analysis',
          durationNote: 'Chapters 1–2',
          topics: ['Introduction to HRM (Ch 1)', 'Human Resource Planning & Job Analysis (Ch 2)'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Recruitment & Selection and Training & Development',
          durationNote: 'Chapters 3–4',
          topics: ['Recruitment & Selection (Ch 3)', 'Training & Development (Ch 4)'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Performance Management & Appraisal and Compensation & Benefits Management',
          durationNote: 'Chapters 5–6',
          topics: [
            'Performance Management & Appraisal (Ch 5)',
            'Compensation & Benefits Management (Ch 6)',
          ],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Employee Relations & Industrial Relations and Legal Aspects in HRM',
          durationNote: 'Chapters 7–8',
          topics: [
            'Employee Relations & Industrial Relations (Ch 7)',
            'Legal Aspects in HRM: PF, ESI, Gratuity, POSH (Ch 8)',
          ],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'HR in Digital Age (HRIS, ATS) and Emerging Trends & Global HRM',
          durationNote: 'Chapters 9–10',
          topics: ['HR in Digital Age: HRIS & ATS (Ch 9)', 'Emerging Trends & Global HRM (Ch 10)'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'HR Skills & Tools',
          durationNote: 'Chapter 11',
          topics: ['Excel HR Trackers & HR Documentation (Ch 11)'],
          projectsAndAssignments: ['5 Projects & HR Operations Portfolio Capstone'],
        }),
      ]),
      practicalTraining: Object.freeze([
        '11 Structured HR E-Book Chapters + Chapter-wise PPTs (Recorded Video Lectures: Not Included)',
      ]),
      projects: Object.freeze(['5 Projects & HR Operations Portfolio Capstone']),
      aiIntegrationSummary: Object.freeze([]),
      finalCapstone: 'HR Operations Portfolio Capstone (5 Projects)',
      learningOutcomes: Object.freeze([
        'Execute end-to-end recruitment, onboarding, appraisal, and statutory HR compliance (PF, ESI, Gratuity, POSH)',
        'Work with HRIS/ATS workflows, Excel HR trackers, and workplace documentation',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1500,
        installmentCount: 6,
        totalClassroomFeeInr: 9000,
        combinedTotalInr: 9499,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,500/month × 6 installments = ₹9,000 (Combined: ₹9,499/-).',
      }),
      paymentTerms: '₹499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months Total Online Access (3M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([
        '11 Structured HR E-Book Chapters + Chapter-wise PPTs',
        'Recorded Video Lectures: Not Included',
      ]),
      practicalLearningStructure: '5 Projects & HR Operations Portfolio Capstone',
      recordedVideos: 'Not Included',
      ebooksReadOnly: '11 Structured HR E-Book Chapters (Read-Only Online)',
      pptsReadOnly: 'Chapter-wise PPTs (Read-Only Online)',
      assignments: '5 Projects & HR Operations Portfolio Capstone',
      assessments: null,
      practicalExercises: 'Excel HR Trackers, Statutory Checklists & 5 HR Projects',
      finalPracticalExamination: 'HR Operations Portfolio Capstone',
      certificationRequirements: Object.freeze([
        'Completion of 5 HR Projects & HR Operations Portfolio Capstone',
      ]),
      certificateEligibility: 'Certificate in HR Management',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months (3M academic duration + 3M bonus).',
      additionalAccessPolicy:
        '3 Months bonus online access beyond the 3-month (90 Days) academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,500/month × 6 installments = ₹9,000 (Combined: ₹9,499/-).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: Certificate in HR Management.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([
        'HR Generalist, Talent Acquisition, Statutory Compliance & HR Operations Readiness',
      ]),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'Certificate in HR Management – Empower Educare',
      description:
        '3 Months (90 Days) Certificate in HR Management (11 Chapters, 6 Modules) with 6 Months Online Access (₹499/- Online One-Time), E-Books + PPTs (Recorded Video Lectures: Not Included), and Optional Varanasi Classroom Training (₹1,500/month × 6).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 16 Specification (Certificate in HR Management)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 17. AI-Powered Personality Development — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-17',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 17,
    name: 'AI-Powered Personality Development',
    fullForm: 'Confidence, Communication, Etiquette & Workplace Leadership Development',
    slug: 'ai-powered-personality-development',
    legacySlugs: Object.freeze(['personality-development']),
    category: null,
    level: 'Beginner',
    aiPowered: true,
    tagline: 'Build Confidence. Improve Communication. Develop Your Personality.',
    shortDescription:
      '3 Months personality development, communication, etiquette & leadership program covering 20 Chapters across 6 Modules with 6 Months total online access (3M + 3M bonus), ₹499/- one-time online fee, optional Varanasi classroom training (₹1,000/month × 3 installments = ₹3,000), 20 Structured E-Book Chapters + PPT Presentations (Recorded Video Lectures: Not Included), and 6 Projects.',
    fullDescription:
      'AI-Powered Personality Development covers 20 structured chapters across 6 modules: Personality Development, Grooming & Etiquette (Ch 1–3), Self-Confidence, Values & Communication Foundation (Ch 4–7), Presentation, Group Discussion & Interview Skills (Ch 8–10), Interpersonal Skills, Problem-Solving & Group Dynamics (Ch 11–14), Conflict Management, Leadership & Time Management (Ch 15–17), and Emotional Intelligence, Stress Management & Personal Well-Being incl. Formal Dressing/Tie Etiquette (Ch 18–20) (+ 6 Projects).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Personality Development, Grooming & Etiquette',
          durationNote: 'Chapters 1–3',
          topics: ['Personality Foundations', 'Personal Grooming & Hygiene', 'Social & Workplace Etiquette'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Self-Confidence, Values & Communication Foundation',
          durationNote: 'Chapters 4–7',
          topics: ['Self-Confidence & Mindset', 'Core Values', 'Communication Foundations'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Presentation, Group Discussion & Interview Skills',
          durationNote: 'Chapters 8–10',
          topics: ['Presentation Skills', 'Group Discussion (GD) Techniques', 'Interview Preparation'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Interpersonal Skills, Problem-Solving & Group Dynamics',
          durationNote: 'Chapters 11–14',
          topics: ['Interpersonal Effectiveness', 'Problem-Solving', 'Group Dynamics'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Conflict Management, Leadership & Time Management',
          durationNote: 'Chapters 15–17',
          topics: ['Conflict Management', 'Leadership Skills', 'Time Management'],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title:
            'Emotional Intelligence, Stress Management & Personal Well-Being incl. Formal Dressing/Tie Etiquette',
          durationNote: 'Chapters 18–20',
          topics: [
            'Emotional Intelligence',
            'Stress Management & Personal Well-Being',
            'Formal Dressing & Tie Etiquette',
          ],
          projectsAndAssignments: ['6 Projects'],
          aiIntegration: ['AI-assisted communication & interview self-practice prompts'],
        }),
      ]),
      practicalTraining: Object.freeze([
        '20 Structured E-Book Chapters + PPT Presentations (Recorded Video Lectures: Not Included)',
      ]),
      projects: Object.freeze(['6 Projects']),
      aiIntegrationSummary: Object.freeze([
        'AI-assisted mock interview preparation and communication practice exercises',
      ]),
      finalCapstone: '6 Practical Personality, GD & Interview Projects',
      learningOutcomes: Object.freeze([
        'Strengthen communication, presentation, group discussion, and interview confidence',
        'Apply conflict management, time management, emotional intelligence, and formal dressing etiquette',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1000,
        installmentCount: 3,
        totalClassroomFeeInr: 3000,
        combinedTotalInr: 3499,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,000/month × 3 installments = ₹3,000 (Combined: ₹3,499/-, 3M duration).',
      }),
      paymentTerms: '₹499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months Total Online Access (3M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([
        '20 Structured E-Book Chapters + PPT Presentations',
        'Recorded Video Lectures: Not Included',
      ]),
      practicalLearningStructure: '6 Projects',
      recordedVideos: 'Not Included',
      ebooksReadOnly: '20 Structured E-Book Chapters (Read-Only Online)',
      pptsReadOnly: 'PPT Presentations (Read-Only Online)',
      assignments: '6 Projects',
      assessments: null,
      practicalExercises: '6 Practical Communication, Etiquette & Interview Projects',
      finalPracticalExamination: null,
      certificationRequirements: Object.freeze(['Completion of 6 Practical Projects']),
      certificateEligibility: 'Certificate in Personality Development',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months (3M academic duration + 3M bonus).',
      additionalAccessPolicy: '3 Months bonus online access beyond the 3-month academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,000/month × 3 installments = ₹3,000 (Combined: ₹3,499/-, 3M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: Certificate in Personality Development.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([
        'Workplace Communication, Group Discussion, Leadership & Interview Readiness',
      ]),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI-Powered Personality Development – Empower Educare',
      description:
        '3 Months AI-Powered Personality Development (20 Chapters, 6 Modules) with 6 Months Online Access (₹499/- Online One-Time), E-Books + PPT Presentations (Recorded Video Lectures: Not Included), and Optional Varanasi Classroom Training (₹1,000/month × 3).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 17 Specification (AI-Powered Personality Development)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 18. Certificate in Sales Management — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-18',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 18,
    name: 'Certificate in Sales Management',
    fullForm: 'Management, Marketing & Sales Skills Development Program',
    slug: 'certificate-in-sales-management',
    legacySlugs: Object.freeze(['ai-powered-sales-management']),
    category: null,
    level: 'Intermediate',
    aiPowered: false,
    tagline:
      'Management, Marketing & Sales Skills Development Program — Understand Management. Master Marketing. Develop Sales Skills.',
    shortDescription:
      '3 Months management, marketing & sales skills program across 3 Modules with 6 Months total online access (3M + 3M bonus), ₹499/- one-time online fee, optional Varanasi classroom training (₹1,500/month), Structured E-Books + PPT Study Materials (Recorded Video Lectures: Not Included), and 4 Projects & Business Marketing & Sales Plan Capstone.',
    fullDescription:
      'Certificate in Sales Management builds core commercial and leadership capability across 3 structured modules: Introduction to Management (Levels, Functions & Managerial Roles), Introduction to Marketing Management (4Ps & Extended 7Ps Marketing Mix, Segmentation), and Overview of Sales Management (Personal Selling, 7 Steps of Sales, Cold Calling & Telesales, Objection Handling, Closing) (+ 4 Projects & Business Marketing & Sales Plan Capstone).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 3,
      durationLabel: '3 Months',
      moduleCount: 3,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Introduction to Management',
          topics: ['Levels of Management', 'Functions of Management', 'Managerial Roles'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Introduction to Marketing Management',
          topics: ['4Ps & Extended 7Ps Marketing Mix', 'Market Segmentation'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Overview of Sales Management',
          topics: [
            'Personal Selling',
            '7 Steps of Sales',
            'Cold Calling & Telesales',
            'Objection Handling & Closing',
          ],
          projectsAndAssignments: ['4 Projects & Business Marketing & Sales Plan Capstone'],
        }),
      ]),
      practicalTraining: Object.freeze([
        'Structured E-Books + PPT Study Materials (Recorded Video Lectures: Not Included)',
      ]),
      projects: Object.freeze(['4 Projects & Business Marketing & Sales Plan Capstone']),
      aiIntegrationSummary: Object.freeze([]),
      finalCapstone: 'Business Marketing & Sales Plan Capstone (4 Projects)',
      learningOutcomes: Object.freeze([
        'Apply management functions and 4Ps/7Ps marketing segmentation in business contexts',
        'Execute personal selling, cold calling, objection handling, and closing across the 7 steps of sales',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 3,
        installmentAmountInr: 1500,
        installmentCount: null,
        totalClassroomFeeInr: null,
        combinedTotalInr: null,
        paymentTermsNote: 'Optional Varanasi Classroom: ₹1,500/month (Separate from Online Fee).',
      }),
      paymentTerms: '₹499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 6,
      additionalAccessMonths: 3,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '6 Months Total Online Access (3M + 3M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([
        'Structured E-Books + PPT Study Materials',
        'Recorded Video Lectures: Not Included',
      ]),
      practicalLearningStructure: '4 Projects & Business Marketing & Sales Plan Capstone',
      recordedVideos: 'Not Included',
      ebooksReadOnly: 'Structured E-Books (Read-Only Online)',
      pptsReadOnly: 'PPT Study Materials (Read-Only Online)',
      assignments: '4 Projects & Business Marketing & Sales Plan Capstone',
      assessments: null,
      practicalExercises: '4 Practical Sales & Marketing Projects',
      finalPracticalExamination: 'Business Marketing & Sales Plan Capstone',
      certificationRequirements: Object.freeze([
        'Completion of 4 Projects & Business Marketing & Sales Plan Capstone',
      ]),
      certificateEligibility: 'Certificate in Sales Management',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 6 Months (3M academic duration + 3M bonus).',
      additionalAccessPolicy: '3 Months bonus online access beyond the 3-month academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,500/month (billed separately from the ₹499/- online course fee).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: Certificate in Sales Management.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([
        'Sales Executive, Business Development & Marketing Operations Readiness',
      ]),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'Certificate in Sales Management – Empower Educare',
      description:
        '3 Months Certificate in Sales Management (3 Modules) with 6 Months Online Access (₹499/- Online One-Time), Structured E-Books + PPT Study Materials (Recorded Video Lectures: Not Included), and Optional Varanasi Classroom Training (₹1,500/month).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 18 Specification (Certificate in Sales Management)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 19. AI-Powered Spoken English Essential — Owner Verified
  Object.freeze({
    id: 'EE-MASTER-19',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 19,
    name: 'AI-Powered Spoken English Essential',
    fullForm:
      'English Communication, Grammar, Vocabulary & Personality Development Program (Beginner to Advanced)',
    slug: 'ai-powered-spoken-english-essential',
    legacySlugs: Object.freeze(['spoken-english']),
    category: null,
    level: 'Beginner',
    aiPowered: true,
    tagline:
      'English Communication, Grammar, Vocabulary & Personality Development Program (Beginner to Advanced)',
    shortDescription:
      '6 Months Spoken English, grammar, vocabulary & personality program covering 35 Chapters across 6 Modules with 12 Months total online access (6M + 6M bonus), ₹499/- one-time online fee, optional Varanasi classroom training (₹1,000/month × 6 installments = ₹6,000), 35 Structured E-Book Chapters + Chapter-wise PPT Presentations (Recorded Video Lectures: Not Included), and 6 Projects.',
    fullDescription:
      'AI-Powered Spoken English Essential guides learners from Beginner to Advanced across 35 chapters in 6 modules: English Language Foundation & Basic Communication (Ch 1–6: Phonics, Parts of Speech, Verbs, Tenses), Everyday Conversation & Basic Expression (Ch 7–10: Be Verbs, Articles, Greetings), Vocabulary Development & Social Communication (Ch 11–15: GD, Public Speaking, Synonyms/Antonyms, Emotions, Time/Weather), Sentence Structure & Advanced Grammar (Ch 16–20: Imperative, Emphatic, Modals, Conjunctions, Wish Sentences), Practical Speaking, Questions & Conversation Skills (Ch 21–28: WH-Questions, Requests/Offers, Contractions, Punctuation, Idioms, Question Tags), and Fluency, Expression & Advanced Speaking Practice (Ch 29–35: Stative Verbs, Opinions, Confused Words, Proverbs, Difficult Words for Hindi Speakers, Countries & Languages) (+ 6 Projects).',
    featured: false,

    academic: Object.freeze({
      durationMonths: 6,
      durationLabel: '6 Months',
      moduleCount: 6,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'English Language Foundation & Basic Communication',
          durationNote: 'Chapters 1–6',
          topics: ['Phonics', 'Parts of Speech', 'Verbs', 'Tenses'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Everyday Conversation & Basic Expression',
          durationNote: 'Chapters 7–10',
          topics: ['Be Verbs', 'Articles', 'Everyday Greetings & Expressions'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Vocabulary Development & Social Communication',
          durationNote: 'Chapters 11–15',
          topics: [
            'Group Discussion (GD)',
            'Public Speaking',
            'Synonyms & Antonyms',
            'Emotions',
            'Time & Weather Expressions',
          ],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Sentence Structure & Advanced Grammar',
          durationNote: 'Chapters 16–20',
          topics: [
            'Imperative Sentences',
            'Emphatic Sentences',
            'Modals',
            'Conjunctions',
            'Wish Sentences',
          ],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'Practical Speaking, Questions & Conversation Skills',
          durationNote: 'Chapters 21–28',
          topics: [
            'WH-Questions',
            'Requests & Offers',
            'Contractions',
            'Punctuation',
            'Idioms & Question Tags',
          ],
        }),
        createDetailedModule({
          moduleNumber: 6,
          title: 'Fluency, Expression & Advanced Speaking Practice',
          durationNote: 'Chapters 29–35',
          topics: [
            'Stative Verbs & Expressing Opinions',
            'Confused Words & Proverbs',
            'Difficult Words for Hindi Speakers',
            'Countries & Languages',
          ],
          projectsAndAssignments: ['6 Projects'],
          aiIntegration: ['AI-assisted spoken English conversation, pronunciation & grammar drills'],
        }),
      ]),
      practicalTraining: Object.freeze([
        '35 Structured E-Book Chapters + Chapter-wise PPT Presentations (Recorded Video Lectures: Not Included)',
      ]),
      projects: Object.freeze(['6 Projects']),
      aiIntegrationSummary: Object.freeze([
        'AI-enabled spoken fluency practice, sentence framing, and vocabulary reinforcement',
      ]),
      finalCapstone: '6 Practical Spoken English & Communication Projects',
      learningOutcomes: Object.freeze([
        'Master English phonics, tenses, modals, WH-questions, idioms, and everyday conversational fluency',
        'Overcome difficult words for Hindi speakers and participate confidently in GD and public speaking',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: true,
        strictlyOptional: true,
        campusLocation: 'Varanasi Campus',
        durationMonths: 6,
        installmentAmountInr: 1000,
        installmentCount: 6,
        totalClassroomFeeInr: 6000,
        combinedTotalInr: 6499,
        paymentTermsNote:
          'Optional Varanasi Classroom: ₹1,000/month × 6 installments = ₹6,000 (Combined: ₹6,499/-, 6M duration).',
      }),
      paymentTerms: '₹499/- (One-Time Online Course Fee)',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 12,
      additionalAccessMonths: 6,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote: '12 Months Total Online Access (6M + 6M bonus).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([
        '35 Structured E-Book Chapters + Chapter-wise PPT Presentations',
        'Recorded Video Lectures: Not Included',
      ]),
      practicalLearningStructure: '6 Projects',
      recordedVideos: 'Not Included',
      ebooksReadOnly: '35 Structured E-Book Chapters (Read-Only Online)',
      pptsReadOnly: 'Chapter-wise PPT Presentations (Read-Only Online)',
      assignments: '6 Projects',
      assessments: null,
      practicalExercises: '6 Practical Spoken English & Fluency Projects',
      finalPracticalExamination: null,
      certificationRequirements: Object.freeze(['Completion of 6 Practical Projects']),
      certificateEligibility: 'Certificate in Spoken English Essentials',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy: 'Total Online Access: 12 Months (6M academic duration + 6M bonus).',
      additionalAccessPolicy: '6 Months bonus online access beyond the 6-month academic duration.',
      classroomTrainingConditions:
        'Optional Varanasi Classroom: ₹1,000/month × 6 installments = ₹6,000 (Combined: ₹6,499/-, 6M duration).',
      supportAndDoubtClearing: null,
      assessmentAndCertificationConditions:
        'Certificate awarded: Certificate in Spoken English Essentials.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([]),
      eligibility: null,
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([
        'Confident English Speaking, Workplace Communication, GD & Public Speaking Readiness',
      ]),
      placementDisclaimer: null,
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'AI-Powered Spoken English Essential – Empower Educare',
      description:
        '6 Months AI-Powered Spoken English Essential (35 Chapters, 6 Modules) with 12 Months Online Access (₹499/- Online One-Time), E-Books + PPT Presentations (Recorded Video Lectures: Not Included), and Optional Varanasi Classroom Training (₹1,000/month × 6).',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference:
        'Owner-Verified Official Course 19 Specification (AI-Powered Spoken English Essential)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),

  // 20. Career Yatra: From Confusion to Clarity — Owner Verified Special Category
  Object.freeze({
    id: 'EE-MASTER-20',
    eduOsCourseId: null,
    code: null,
    catalogOrder: 20,
    name: 'Career Yatra: From Confusion to Clarity',
    fullForm: 'Special Category • Self-Guidance Program',
    slug: 'career-yatra',
    legacySlugs: Object.freeze(['career-yatra-from-confusion-to-clarity']),
    category: null,
    level: null,
    aiPowered: null,
    tagline: 'Explore. Plan. Prepare. Achieve.',
    shortDescription:
      'Self-Paced Online Career Guidance Program authored & mentored by Mr. Ashish Verma (Career Visioning Expertise Since 2003). Includes 5 Modules, 5 Structured Career Guidance E-Books, PPTs & Visual Guides, 9 Exclusive Career Growth Bonus Guides, 10-Step Framework + 5 Projects in Dual-Language (Hindi + English) for ₹499/- (₹2,999/- MRP comparison; Classroom Training: Not Required).',
    fullDescription:
      'Career Yatra: From Confusion to Clarity is a Special Category Self-Guidance Program created by Mr. Ashish Verma — Founder & Director, Empower Educare (Career Visioning Expertise Since 2003). Delivered as Self-Paced Online Learning (12-Month Suggested Academic Roadmap; 12 Months Official Online Access; Lifetime Promotional Access Variant Noted in Brochure) in Dual-Language (Hindi + English), the program features 5 Modules, 5 Structured Career Guidance E-Books, PPTs & Visual Guides, 9 Exclusive Career Growth Bonus Guides, and a 10-Step Framework + 5 Projects. Recorded Videos: Not Included. Classroom Training: Not Required. No formal examination or certification; no guaranteed job placement or 1-on-1 counselling.',
    featured: true,

    academic: Object.freeze({
      durationMonths: 12,
      durationLabel: 'Self-Paced Online Learning (12-Month Suggested Academic Roadmap)',
      moduleCount: 5,
      modules: Object.freeze([
        createDetailedModule({
          moduleNumber: 1,
          title: 'Government & Private Sector Careers: Scope, Skills & Selection',
          topics: ['Government & Private Sector Careers: Scope, Skills & Selection'],
        }),
        createDetailedModule({
          moduleNumber: 2,
          title: 'Career Options After Class 10+2, Graduation & P.G.',
          topics: ['Career Options After Class 10+2, Graduation & P.G.'],
        }),
        createDetailedModule({
          moduleNumber: 3,
          title: 'Beyond Jobs: Education, Entrepreneurship & Financial Support',
          topics: ['Beyond Jobs: Education, Entrepreneurship & Financial Support'],
        }),
        createDetailedModule({
          moduleNumber: 4,
          title: 'Future Career Trends in the AI Era: Jobs, Skills & Selection',
          topics: ['Future Career Trends in the AI Era: Jobs, Skills & Selection'],
        }),
        createDetailedModule({
          moduleNumber: 5,
          title: 'How to Build Your Career Plan: From Confusion to Clarity (10-Step Framework + 5 Projects)',
          topics: ['10-Step Framework for Career Planning', '5 Structured Career Planning Projects'],
          projectsAndAssignments: ['5 Projects (10-Step Framework + 5 Projects)'],
        }),
      ]),
      practicalTraining: Object.freeze([
        '5 Structured Career Guidance E-Books, PPTs & Visual Guides',
        'Dual-Language (Hindi + English)',
        '9 Exclusive Career Growth Bonus Guides: Grooming & Hygiene, Etiquettes & Manners, Communication Skills, Interview Skills, The Black Box Resume/ATS Guide, Freshman Interview Kit, Procrastination Killer Guide, Motivational Mindset Prompts, The Pro Planner System',
      ]),
      projects: Object.freeze(['5 Projects (10-Step Framework + 5 Projects)']),
      aiIntegrationSummary: Object.freeze([
        'Module 4 covers Future Career Trends in the AI Era: Jobs, Skills & Selection',
      ]),
      finalCapstone: '10-Step Career Plan Framework + 5 Self-Guidance Projects',
      learningOutcomes: Object.freeze([
        'Explore government and private sector career paths, scope, skills, and selection criteria',
        'Compare structured pathways after Class 10+2, Graduation, and Post-Graduation',
        'Evaluate higher education, entrepreneurship, and financial support opportunities alongside AI-era career trends',
        'Build a personalized Career Plan using the 10-Step Framework and 5 Projects',
      ]),
    }),

    commercial: Object.freeze({
      onlineCourseFeeInr: 499,
      optionalClassroom: Object.freeze({
        available: false,
        strictlyOptional: true,
        campusLocation: null,
        durationMonths: null,
        installmentAmountInr: null,
        installmentCount: null,
        totalClassroomFeeInr: null,
        combinedTotalInr: null,
        paymentTermsNote: 'Classroom Training: Not Required (Self-Paced Online Program).',
      }),
      paymentTerms:
        '₹499/- (One-Time Payment; promotional comparison against ₹2,999/- MRP) · Classroom Training: Not Required',
    }),

    digitalAccess: Object.freeze({
      totalAccessMonths: 12,
      additionalAccessMonths: 0,
      accessPlatform: 'Empower Educare Online Portal & Android App',
      androidAppAvailable: true,
      webAccessAvailable: true,
      accessSummaryNote:
        'Self-Paced Online Learning (12-Month Suggested Academic Roadmap; 12 Months Official Online Access; Lifetime Promotional Access Variant Noted in Brochure).',
    }),

    learningPackage: Object.freeze({
      learningMethodology: Object.freeze([
        'Author / Mentor: Mr. Ashish Verma — Founder & Director, Empower Educare (Career Visioning Expertise Since 2003)',
        '5 Structured Career Guidance E-Books, PPTs & Visual Guides — Dual-Language (Hindi + English)',
        'Recorded Videos: Not Included',
        '9 Exclusive Career Growth Bonus Guides: (1) Grooming & Hygiene, (2) Etiquettes & Manners, (3) Communication Skills, (4) Interview Skills, (5) The Black Box Resume/ATS Guide, (6) Freshman Interview Kit, (7) Procrastination Killer Guide, (8) Motivational Mindset Prompts, (9) The Pro Planner System',
      ]),
      practicalLearningStructure: '10-Step Framework + 5 Projects (Self-Paced Career Planning Exercises)',
      recordedVideos: 'Not Included',
      ebooksReadOnly:
        '5 Structured Career Guidance E-Books, PPTs & Visual Guides + 9 Exclusive Career Growth Bonus Guides — Dual-Language (Hindi + English)',
      pptsReadOnly: 'Included (PPTs & Visual Guides — Dual-Language Hindi + English)',
      assignments: '5 Projects (10-Step Framework + 5 Projects)',
      assessments: 'No formal examination or certification',
      practicalExercises: '10-Step Framework + 5 Self-Guidance Career Projects',
      finalPracticalExamination: 'No formal examination or certification',
      certificationRequirements: Object.freeze([
        'No formal examination or certification; no guaranteed job placement or 1-on-1 counselling.',
      ]),
      certificateEligibility:
        'No formal examination or certification; no guaranteed job placement or 1-on-1 counselling.',
      studyMaterialPolicy: STANDARD_STUDY_MATERIAL_POLICY,
    }),

    policies: Object.freeze({
      digitalAccessValidityPolicy:
        'Self-Paced Online Learning (12-Month Suggested Academic Roadmap; 12 Months Official Online Access; Lifetime Promotional Access Variant Noted in Brochure).',
      additionalAccessPolicy: null,
      classroomTrainingConditions: 'Classroom Training: Not Required.',
      supportAndDoubtClearing:
        'Self-guidance digital program; no guaranteed job placement or 1-on-1 counselling.',
      assessmentAndCertificationConditions:
        'No formal examination or certification; no guaranteed job placement or 1-on-1 counselling.',
      refundOrCancellationPolicy: null,
    }),

    career: Object.freeze({
      targetAudience: Object.freeze([
        'Class 10+2 students, college undergraduates, graduates, postgraduates, and job seekers seeking structured career clarity',
      ]),
      eligibility:
        'Open to Class 10+2, Graduation, and Post-Graduation learners as well as early-career aspirants (Hindi + English).',
      potentialCareerRoles: Object.freeze([]),
      careerPreparation: Object.freeze([
        'Grooming & Hygiene',
        'Etiquettes & Manners',
        'Communication Skills',
        'Interview Skills',
        'The Black Box Resume/ATS Guide',
        'Freshman Interview Kit',
        'Procrastination Killer Guide',
        'Motivational Mindset Prompts',
        'The Pro Planner System',
      ]),
      placementDisclaimer:
        'No formal examination or certification; no guaranteed job placement or 1-on-1 counselling. Authored & mentored by Mr. Ashish Verma — Founder & Director, Empower Educare (Career Visioning Expertise Since 2003).',
    }),

    faqs: Object.freeze([]),

    seo: Object.freeze({
      title: 'Career Yatra: From Confusion to Clarity – Empower Educare',
      description:
        'Special Category Self-Guidance Program by Mr. Ashish Verma (Career Visioning Expertise Since 2003). 5 Modules, 5 E-Books & Visual Guides, 9 Bonus Guides in Hindi + English at ₹499/-.',
    }),

    verification: Object.freeze({
      syllabusSourceStatus: 'owner_verified',
      feeVerificationStatus: 'owner_verified',
      durationVerificationStatus: 'owner_verified',
      contentApprovalStatus: 'owner_verified',
      publicationStatus: 'published_full',
      sourceReference: 'Owner-Verified Special Category Program Specification (Career Yatra)',
      lastUpdated: LAST_UPDATED_ISO,
    }),
  }),
]);

function normalizeSlugInput(rawSlug: string | null | undefined): string {
  if (typeof rawSlug !== 'string') return '';
  return rawSlug.trim().replace(/^\/+|\/+$/g, '').toLowerCase();
}

/**
 * Deterministically resolves a course by canonical slug or explicit legacy alias.
 * Performs case-insensitive, whitespace/slash-safe input normalization without mutating source data.
 */
export function resolveCourseBySlug(
  slug: string | null | undefined
): CourseMasterRecord | undefined {
  const normalized = normalizeSlugInput(slug);
  if (!normalized) return undefined;

  const directMatch = COURSE_MASTER_LIST.find(
    (course) => course.slug.toLowerCase() === normalized
  );
  if (directMatch) return directMatch;

  const mappedCanonical = LEGACY_COURSE_SLUG_ALIASES[normalized];
  if (mappedCanonical) {
    const aliasTarget = COURSE_MASTER_LIST.find(
      (course) => course.slug.toLowerCase() === mappedCanonical.toLowerCase()
    );
    if (aliasTarget) return aliasTarget;
  }

  return COURSE_MASTER_LIST.find((course) =>
    course.legacySlugs.some((legacy) => legacy.toLowerCase() === normalized)
  );
}

/**
 * Deterministically retrieves a course by internal registry ID without mutating source data.
 */
export function getCourseById(
  id: string | null | undefined
): CourseMasterRecord | undefined {
  if (typeof id !== 'string') return undefined;
  const normalized = id.trim().toUpperCase();
  if (!normalized) return undefined;

  return COURSE_MASTER_LIST.find((course) => course.id.toUpperCase() === normalized);
}

/**
 * Formats an INR monetary amount safely. Returns `null` for null, undefined, NaN, infinite, or negative inputs.
 */
export function formatInr(amount: InrAmount | null | undefined): string | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    return null;
  }
  const hasFractional = !Number.isInteger(amount);
  const formatted = amount.toLocaleString('en-IN', {
    minimumFractionDigits: hasFractional ? 2 : 0,
    maximumFractionDigits: hasFractional ? 2 : 0,
  });
  return `₹${formatted}`;
}

/**
 * Formats a duration in months safely. Returns `null` for null, undefined, NaN, infinite, or non-positive inputs.
 */
export function formatDuration(months: number | null | undefined): string | null {
  if (typeof months !== 'number' || !Number.isFinite(months) || months <= 0) {
    return null;
  }
  if (months === 1.5) return '45 Days';
  return months === 1 ? '1 Month' : `${months} Months`;
}

/**
 * Formats an optional classroom fee summary safely while keeping classroom training duration
 * clearly separate from installment count and keeping classroom fees distinct from online fees.
 */
export function formatClassroomSummary(
  classroom: ClassroomFeeOption | null | undefined
): string | null {
  if (!classroom || classroom.available !== true) {
    return null;
  }

  const installmentAmt = formatInr(classroom.installmentAmountInr);
  const totalClassroom = formatInr(classroom.totalClassroomFeeInr);
  const durationText = formatDuration(classroom.durationMonths);
  const validInstallmentCount =
    typeof classroom.installmentCount === 'number' &&
    Number.isFinite(classroom.installmentCount) &&
    classroom.installmentCount > 0
      ? classroom.installmentCount
      : null;

  const prefix = durationText
    ? `Optional Classroom (${durationText})`
    : 'Optional Classroom';

  if (installmentAmt && validInstallmentCount !== null && totalClassroom) {
    const installmentWord = validInstallmentCount === 1 ? 'installment' : 'installments';
    return `${prefix}: ${installmentAmt} × ${validInstallmentCount} ${installmentWord} = ${totalClassroom} (Separate from Online Fee)`;
  }

  if (totalClassroom) {
    return `${prefix}: ${totalClassroom} (Separate from Online Fee)`;
  }

  if (installmentAmt) {
    return `${prefix}: ${installmentAmt}/month (Separate from Online Fee)`;
  }

  return null;
}

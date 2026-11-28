/**
 * Empower Educare — Grounded AI Career Guidance & Student Learning Assistance Engine
 *
 * Controls, Privacy & Cost Guardrails:
 * - Operates 100% deterministically on verified Empower Educare Course Master & LMS data
 *   with zero unapproved paid external API calls (₹0 external LLM spend).
 * - Never fabricates course fees, durations, placement guarantees, or exam grades.
 * - Strictly ISO 9001:2015 / IAF / MCA / MSME institutional branding (zero NSDC claims).
 * - Strictly read-only on student LMS data: cannot alter assignments, exam attempts,
 *   certificates, or financial records.
 * - Rejects sensitive government ID numbers (Aadhaar/PAN/Passport) and strips HTML tags.
 */

import { BRAND_CONTACT } from '../data/brandConfig';
import {
  formatClassroomSummary,
  formatDuration,
  formatInr,
  hasVerifiedCommercialInfo,
  hasVerifiedDuration,
  hasVerifiedModuleOutline,
} from './courseService';
import type { CourseMasterRecord } from '../types/courseMaster';
import type { LearningMode } from '../types';

import type {
  AiProviderConfig,
  AiUsageFeatureKey,
  AiUsageLogEntry,
} from './aiGovernanceEngine';
import { DEFAULT_AI_PROVIDER_CONFIG } from './aiGovernanceEngine';

export type AiLanguagePreference = 'en' | 'hinglish';

export interface AiGuardrailConfig {
  readonly publicCareerCounselorEnabled: boolean;
  readonly studentLearningAssistantEnabled: boolean;
  readonly aiAssessmentAssistanceEnabled: boolean;
  readonly aiContentAssistanceEnabled: boolean;
  readonly aiAutomationEnabled: boolean;
  readonly maxPublicSessionTurns: number;
  readonly maxStudentDailyPrompts: number;
  readonly maxAdminDailyDrafts: number;
  readonly maxPromptChars: number;
  readonly monthlyTokenQuota: number;
  readonly monthlyBudgetCapInr: 0;
  readonly allowExternalPaidAi: false; // Hard-locked false unless explicitly provisioned server-side
}

export interface AiUsageSnapshot {
  readonly config: AiGuardrailConfig;
  readonly provider: AiProviderConfig;
  readonly publicSessionTurnsUsed: number;
  readonly studentDailyPromptsUsed: number;
  readonly adminDailyDraftsUsed: number;
  readonly lastUsageDateIst: string;
  readonly careerCounselorSessionsCount: number;
  readonly studentStudyAssistsCount: number;
  readonly assessmentAssistsCount: number;
  readonly contentDraftsGeneratedCount: number;
  readonly automationRunsCount: number;
  readonly careerLeadsCapturedCount: number;
  readonly totalEstimatedTokens: number;
  readonly estimatedExternalCostInr: 0;
  readonly tokensByFeature: Readonly<Record<AiUsageFeatureKey, number>>;
  readonly callsByFeature: Readonly<Record<AiUsageFeatureKey, number>>;
  readonly recentLogs: readonly AiUsageLogEntry[];
}

export const DEFAULT_AI_GUARDRAIL_CONFIG: AiGuardrailConfig = {
  publicCareerCounselorEnabled: true,
  studentLearningAssistantEnabled: true,
  aiAssessmentAssistanceEnabled: true,
  aiContentAssistanceEnabled: true,
  aiAutomationEnabled: true,
  maxPublicSessionTurns: 20,
  maxStudentDailyPrompts: 30,
  maxAdminDailyDrafts: 40,
  maxPromptChars: 500,
  monthlyTokenQuota: DEFAULT_AI_PROVIDER_CONFIG.monthlyTokenQuota,
  monthlyBudgetCapInr: 0,
  allowExternalPaidAi: false,
};

export const AI_CAREER_NON_GUARANTEE_NOTICE =
  'Guidance Notice: AI Career Counselor recommendations are generated from Empower Educare’s verified course catalogue to help you explore pathways and compare programs. They do not guarantee admission eligibility, examination outcomes, job placement, or salary packages.';

export const AI_WIDGET_BOTTOM_DISCLAIMER =
  'Guidance only (no job guarantee); verify tax/AI outputs.';

export const AI_LEARNING_INTEGRITY_NOTICE =
  'Academic Integrity & Non-Guarantee Notice: AI explanations, revision plans, and practice quiz drafts are strictly separate from official LMS grading and certification. They do not replace official faculty evaluation, do not modify exam grades or certificates, do not guarantee exam scores or career outcomes, and must not be submitted verbatim as graded assignment work.';

const SENSITIVE_GOV_ID_PATTERNS: readonly RegExp[] = [
  /\baadhaar\b/i,
  /\baadhar\b/i,
  /\buidai\b/i,
  /\bpan\s*(card|no|number)\b/i,
  /\b[A-Z]{5}\d{4}[A-Z]\b/,
  /\b\d{4}\s?\d{4}\s?\d{4}\b/,
];

const DEVANAGARI_RX = /[\u0900-\u097F]/;

const HINGLISH_MARKERS: readonly RegExp[] = [
  DEVANAGARI_RX,
  /\b(mujhe|mera|meri|kya|kaise|kaunsa|konsa|kaunsi|chahiye|karna|karu|batao|bataiye|samjhao|samjha|padhai|kitna|kitni|achha|accha|behtar|naukri|shiksha|taiyari|sikhna|seekhna|bhai|nahi|hai|hain|mein|ke liye|baad|sahi|kahan|kaha|kab|milta|milega|hota|hoti|shuru|wala|wali|kisht|kist|namaste|namaskar)\b/i,
];

export function detectDevanagariInput(text: string): boolean {
  return DEVANAGARI_RX.test(text);
}

export function detectHinglishInput(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;
  return HINGLISH_MARKERS.some((rx) => rx.test(normalized));
}

export function sanitizeAiPrompt(
  raw: string,
  maxChars = DEFAULT_AI_GUARDRAIL_CONFIG.maxPromptChars
): {
  readonly ok: boolean;
  readonly cleaned: string;
  readonly error?: string;
} {
  const cleaned = raw.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return {
      ok: false,
      cleaned: '',
      error: 'Please enter a question or pick one of the suggested prompts.',
    };
  }
  if (cleaned.length > maxChars) {
    return {
      ok: false,
      cleaned: cleaned.slice(0, maxChars),
      error: `Keep your question under ${maxChars} characters for fast, focused guidance.`,
    };
  }
  if (SENSITIVE_GOV_ID_PATTERNS.some((rx) => rx.test(cleaned))) {
    return {
      ok: false,
      cleaned: '',
      error:
        'For your privacy, please do not enter sensitive government ID numbers (such as Aadhaar or PAN) in AI prompts.',
    };
  }
  return { ok: true, cleaned };
}

export type CounselorIntentId =
  | 'COURSE_SELECTION'
  | 'COURSE_FEES'
  | 'INSTALLMENT_FACILITY'
  | 'SYLLABUS'
  | 'ONLINE_LEARNING'
  | 'VARANASI_CLASSROOM'
  | 'CAREER_OPTIONS'
  | 'ADMISSION_PROCESS'
  | 'COURSE_COMPARISON'
  | 'SCHOLARSHIPS_OFFERS'
  | 'CERTIFICATION_VALIDITY'
  | 'CAREER_YATRA'
  | 'STUDY_MATERIALS_AI_HELP'
  | 'FREE_DEMO_COUNSELING'
  | 'JOB_INTERVIEW_SUPPORT'
  | 'WORKING_PROFESSIONALS_BUSINESS'
  | 'BEGINNERS_NO_BACKGROUND'
  | 'EXAM_ASSESSMENT_PATTERN'
  | 'BOOKS_EBOOKS_STORE'
  | 'CONTACT_VARANASI_LOCATION'
  | 'ACCOUNTING_GST'
  | 'EXCEL_ANALYTICS'
  | 'COMPUTER_GOVT'
  | 'COMMUNICATION_CAREER'
  | 'GENERAL';

export interface CounselorQuickPill {
  readonly id: CounselorIntentId;
  readonly label: string;
  readonly promptEn: string;
  readonly promptHinglish: string;
}

export const COUNSELOR_QUICK_PILLS: readonly CounselorQuickPill[] = [
  {
    id: 'COURSE_SELECTION',
    label: 'Course Selection',
    promptEn: 'Help me choose the right course from your 20 official programs',
    promptHinglish: 'Mere background ke hisab se sahi course kaise chunein?',
  },
  {
    id: 'COURSE_FEES',
    label: 'Course Fees',
    promptEn: 'What are the verified online course fees across Empower Educare courses?',
    promptHinglish: 'Empower Educare ke courses ki online fee kitni hai?',
  },
  {
    id: 'INSTALLMENT_FACILITY',
    label: 'Installment Facility',
    promptEn: 'Is installment facility available for paying course fees?',
    promptHinglish: 'Kya course fees installments (kisht) mein pay kar sakte hain?',
  },
  {
    id: 'SYLLABUS',
    label: 'Syllabus',
    promptEn: 'What syllabus and practical modules are covered in your courses?',
    promptHinglish: 'Courses ka syllabus aur practical modules kya-kya cover karte hain?',
  },
  {
    id: 'ONLINE_LEARNING',
    label: 'Online Learning',
    promptEn: 'How does Online Learning work in the Empower Educare Student Portal?',
    promptHinglish: 'Online learning aur Student Portal LMS kaise kaam karta hai?',
  },
  {
    id: 'VARANASI_CLASSROOM',
    label: 'Varanasi Classroom',
    promptEn: 'Tell me about Optional Varanasi Classroom training at Nichibagh',
    promptHinglish: 'Nichibagh Varanasi mein optional classroom training kaise hoti hai?',
  },
  {
    id: 'CAREER_OPTIONS',
    label: 'Career Options',
    promptEn: 'What career options and job roles do accounting, Excel & IT skills prepare for?',
    promptHinglish: 'Accounting, Excel aur computer courses ke baad kaunse career options hain?',
  },
  {
    id: 'ADMISSION_PROCESS',
    label: 'Admission Process',
    promptEn: 'What is the step-by-step admission process at Empower Educare?',
    promptHinglish: 'Admission process step-by-step kaise hota hai?',
  },
  {
    id: 'COURSE_COMPARISON',
    label: 'Course Comparison',
    promptEn: 'Compare TallyPrime Ultimate vs CAE vs ADFA',
    promptHinglish: 'TallyPrime Ultimate, CAE aur ADFA compare karke batayein',
  },
  {
    id: 'SCHOLARSHIPS_OFFERS',
    label: 'Scholarships & Offers',
    promptEn: 'Are there any scholarships, coupon codes, or student offers available?',
    promptHinglish: 'Kya scholarships, coupon codes ya student offers available hain?',
  },
  {
    id: 'CERTIFICATION_VALIDITY',
    label: 'Certification & Validity',
    promptEn: 'Tell me about certification validity and QR online verification',
    promptHinglish: 'Certificate ki validity aur online QR verification kaise hoti hai?',
  },
  {
    id: 'CAREER_YATRA',
    label: 'Career Yatra',
    promptEn: 'What is the Career Yatra: From Confusion to Clarity program?',
    promptHinglish: 'Career Yatra: From Confusion to Clarity course mein kya sikhaya jata hai?',
  },
  {
    id: 'STUDY_MATERIALS_AI_HELP',
    label: 'Study Materials & AI Help',
    promptEn: 'What study materials, e-books, and AI study help do enrolled students get?',
    promptHinglish: 'Enrolled students ko kaunse study materials aur AI study help milte hain?',
  },
  {
    id: 'FREE_DEMO_COUNSELING',
    label: 'Free Demo / Counseling',
    promptEn: 'Can I book a free counseling session or try free practice tests first?',
    promptHinglish: 'Kya free counseling session ya free practice test try kar sakte hain?',
  },
  {
    id: 'JOB_INTERVIEW_SUPPORT',
    label: 'Job & Interview Support',
    promptEn: 'Do you provide job readiness, resume, and interview support?',
    promptHinglish: 'Kya job readiness, resume aur interview support milta hai?',
  },
  {
    id: 'WORKING_PROFESSIONALS_BUSINESS',
    label: 'Working Professionals & Business',
    promptEn: 'Which courses suit working professionals and business owners?',
    promptHinglish: 'Working professionals aur business owners ke liye kaunse courses best hain?',
  },
  {
    id: 'BEGINNERS_NO_BACKGROUND',
    label: 'Beginners (No Background)',
    promptEn: 'I am a complete beginner with no computer or accounting background. Where should I start?',
    promptHinglish: 'Main beginner hoon, computer ya accounting ka zero experience hai—kahan se shuru karoon?',
  },
  {
    id: 'EXAM_ASSESSMENT_PATTERN',
    label: 'Exam & Assessment Pattern',
    promptEn: 'How do module exams, assignments, and assessments work?',
    promptHinglish: 'Module exams, assignments aur grading pattern kaisa hota hai?',
  },
  {
    id: 'BOOKS_EBOOKS_STORE',
    label: 'Books & e-Books Store',
    promptEn: 'Tell me about Empower Educare Books & e-Books Store by Ashish Verma',
    promptHinglish: 'Empower Educare Books aur e-Books store ke baare mein batayein',
  },
  {
    id: 'CONTACT_VARANASI_LOCATION',
    label: 'Contact & Varanasi Location',
    promptEn: 'What is your Nichibagh, Varanasi center address and WhatsApp helpline?',
    promptHinglish: 'Nichibagh Varanasi center ka address aur WhatsApp number kya hai?',
  },
];

export interface CareerPathwayStep {
  readonly stage: string;
  readonly title: string;
  readonly detail: string;
}

export interface CourseComparisonItem {
  readonly slug: string;
  readonly name: string;
  readonly fullForm: string | null;
  readonly onlineFeeLabel: string;
  readonly classroomLabel: string;
  readonly durationLabel: string;
  readonly digitalAccessLabel: string;
  readonly modulesLabel: string;
  readonly categoryLabel: string;
  readonly verifiedCommercial: boolean;
}

export interface CareerCounselorReply {
  readonly detectedLanguage: AiLanguagePreference;
  readonly intentId: CounselorIntentId;
  readonly headline: string;
  readonly answerText: string;
  readonly bulletPoints: readonly string[];
  readonly recommendedCourses: readonly CourseMasterRecord[];
  readonly careerPathway: readonly CareerPathwayStep[];
  readonly comparisonItems: readonly CourseComparisonItem[];
  readonly suggestedFollowUps: readonly string[];
  readonly actionLink?: {
    readonly label: string;
    readonly path: string;
  };
  readonly domainKey:
    | 'ACCOUNTING_GST'
    | 'EXCEL_ANALYTICS'
    | 'COMPUTER_GOVT'
    | 'COMMUNICATION_CAREER'
    | 'COMPARISON'
    | 'GENERAL';
}

export type FinderGoalId =
  | 'ACCOUNTING_GST'
  | 'EXCEL_OFFICE'
  | 'COMPUTER_GOVT'
  | 'CAREER_COMM_BIZ';

export type FinderQualificationId =
  | '10TH_12TH'
  | 'BCOM_GRADUATE'
  | 'WORKING_BUSINESS'
  | 'COMPLETE_BEGINNER';

export interface GuidedFinderRecommendation {
  readonly summaryHeadline: string;
  readonly summaryText: string;
  readonly modeGuidance: string;
  readonly recommendedCourses: readonly CourseMasterRecord[];
  readonly bulletNotes: readonly string[];
}

export function recommendCoursesFrom3StepFinder(input: {
  readonly goal: FinderGoalId;
  readonly qualification: FinderQualificationId;
  readonly mode: LearningMode;
  readonly language: AiLanguagePreference;
  readonly publicCourses: readonly CourseMasterRecord[];
}): GuidedFinderRecommendation {
  const isHinglish = input.language === 'hinglish';
  const courses = input.publicCourses;

  let keywordGroups: readonly (readonly string[])[] = [];
  if (input.goal === 'ACCOUNTING_GST') {
    if (input.qualification === 'COMPLETE_BEGINNER' || input.qualification === '10TH_12TH') {
      keywordGroups = [
        ['tallyprime', 'basic'],
        ['cae'],
        ['adfa'],
        ['tallyprime', 'essentials'],
      ];
    } else if (input.qualification === 'WORKING_BUSINESS') {
      keywordGroups = [
        ['tallyprime', 'taxation'],
        ['tallyprime', 'ultimate'],
        ['excel'],
      ];
    } else {
      keywordGroups = [
        ['tallyprime', 'ultimate'],
        ['cae'],
        ['adfa'],
      ];
    }
  } else if (input.goal === 'EXCEL_OFFICE') {
    if (input.qualification === 'COMPLETE_BEGINNER') {
      keywordGroups = [['boc'], ['office'], ['excel']];
    } else {
      keywordGroups = [['excel'], ['office'], ['adca']];
    }
  } else if (input.goal === 'COMPUTER_GOVT') {
    if (input.qualification === 'COMPLETE_BEGINNER') {
      keywordGroups = [['boc'], ['ccc'], ['dca']];
    } else {
      keywordGroups = [['ccc'], ['adca'], ['dca']];
    }
  } else {
    if (input.qualification === 'WORKING_BUSINESS') {
      keywordGroups = [
        ['digital', 'marketing'],
        ['hr', 'management'],
        ['sales', 'management'],
        ['spoken', 'english'],
      ];
    } else {
      keywordGroups = [
        ['career', 'yatra'],
        ['spoken', 'english'],
        ['personality'],
        ['digital', 'marketing'],
      ];
    }
  }

  const matched = findCoursesMatchingKeywords(courses, keywordGroups, 3);
  const recommended = matched.length ? matched : courses.slice(0, 3);

  const modeGuidance =
    input.mode === 'Classroom'
      ? isHinglish
        ? 'Optional Varanasi Classroom (Nichibagh): Offline lab guidance alag optional fee ke saath available hai—online course fee hamesha transparent aur separate rehti hai.'
        : 'Optional Varanasi Classroom (Nichibagh): In-person practical lab sessions are available as a clearly separated optional add-on alongside your online course access.'
      : input.mode === 'Hybrid'
        ? isHinglish
          ? 'Hybrid Mode: Student Portal par 24×7 digital modules + Nichibagh, Varanasi campus mein optional practical lab practice.'
          : 'Hybrid Mode: Combine 24×7 digital LMS study materials with optional in-person lab practice at our Nichibagh, Varanasi campus.'
        : isHinglish
          ? '100% Online Mode: Kahin se bhi Student Portal LMS, E-Books, PPTs, Topic Audios, aur online assessments ke saath padhein.'
          : '100% Online Mode: Learn from anywhere via the Student Portal LMS with structured study notes, view-only e-books, topic audios, and online assessments.';

  const bulletNotes = recommended.map((c) => {
    const fee =
      hasVerifiedCommercialInfo(c) && c.commercial.onlineCourseFeeInr !== null
        ? formatInr(c.commercial.onlineCourseFeeInr) ?? 'Confirm with desk'
        : 'Confirm with desk';
    const dur =
      hasVerifiedDuration(c) && c.academic.durationMonths !== null
        ? formatDuration(c.academic.durationMonths) ?? 'Structured'
        : 'Structured';
    return `${c.name} — Verified Online Fee: ${fee} · Duration: ${dur}`;
  });

  return {
    summaryHeadline: isHinglish
      ? 'Aapke Profile ke Hisab se Best Verified Matches'
      : 'Top Verified Matches for Your Profile',
    summaryText: isHinglish
      ? 'Aapke goal, current qualification aur preferred mode ke basis par Empower Educare ke official 20-course catalogue se ye programs sabse relevant hain:'
      : 'Based on your career goal, current qualification, and preferred learning mode, here are your best-matched verified courses from our official 20-course catalogue:',
    modeGuidance,
    recommendedCourses: recommended,
    bulletNotes,
  };
}

export function buildCourseComparisonMatrix(
  slugs: readonly string[],
  publicCourses: readonly CourseMasterRecord[]
): readonly CourseComparisonItem[] {
  const uniqueSlugs = Array.from(new Set(slugs)).slice(0, 3);
  const selected = uniqueSlugs
    .map((slug) => publicCourses.find((c) => c.slug === slug))
    .filter((c): c is CourseMasterRecord => Boolean(c));

  return selected.map((course) => {
    const verifiedCommercial = hasVerifiedCommercialInfo(course);
    const verifiedDuration = hasVerifiedDuration(course);
    const verifiedModules = hasVerifiedModuleOutline(course);

    const onlineFeeLabel =
      verifiedCommercial && course.commercial.onlineCourseFeeInr !== null
        ? formatInr(course.commercial.onlineCourseFeeInr) ?? 'Not yet announced'
        : 'Not yet announced';
    const classroomLabel =
      course.commercial.optionalClassroom?.available === false
        ? 'Not required (Online)'
        : formatClassroomSummary(course.commercial.optionalClassroom) ??
          'Contact office for schedule';
    const durationLabel =
      verifiedDuration && course.academic.durationMonths !== null
        ? formatDuration(course.academic.durationMonths) ??
          course.academic.durationLabel ??
          'Not yet announced'
        : course.academic.durationLabel || 'Not yet announced';
    const digitalAccessLabel =
      course.digitalAccess.totalAccessMonths !== null
        ? formatDuration(course.digitalAccess.totalAccessMonths) ?? 'Included'
        : 'Confirmed on enrollment';
    const modulesLabel =
      verifiedModules && course.academic.moduleCount !== null
        ? `${course.academic.moduleCount} Verified Modules`
        : 'Structured syllabus';

    return {
      slug: course.slug,
      name: course.name,
      fullForm: course.fullForm ?? null,
      onlineFeeLabel,
      classroomLabel,
      durationLabel,
      digitalAccessLabel,
      modulesLabel,
      categoryLabel: course.category?.label ?? 'Skill Program',
      verifiedCommercial,
    };
  });
}

function findCoursesMatchingKeywords(
  courses: readonly CourseMasterRecord[],
  keywordGroups: readonly (readonly string[])[],
  limit = 3
): CourseMasterRecord[] {
  const picked: CourseMasterRecord[] = [];
  const seen = new Set<string>();

  for (const group of keywordGroups) {
    const patterns = group.map(
      (k) => new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    );
    for (const c of courses) {
      if (seen.has(c.id)) continue;
      const haystack = `${c.name} ${c.fullForm ?? ''} ${c.category?.label ?? ''} ${c.slug}`;
      if (patterns.every((p) => p.test(haystack))) {
        picked.push(c);
        seen.add(c.id);
        if (picked.length >= limit) return picked;
      }
    }
  }
  return picked;
}

function formatCourseFeeLine(course: CourseMasterRecord): string {
  const fee =
    hasVerifiedCommercialInfo(course) && course.commercial.onlineCourseFeeInr !== null
      ? formatInr(course.commercial.onlineCourseFeeInr) ?? 'Confirm at desk'
      : 'Confirm at desk';
  const duration =
    hasVerifiedDuration(course) && course.academic.durationMonths !== null
      ? formatDuration(course.academic.durationMonths) ?? 'Structured'
      : 'Structured';
  return `${course.name}: ${fee} Online (${duration})`;
}

export function generateCareerCounselorReply(input: {
  readonly prompt: string;
  readonly preferredLanguage: AiLanguagePreference;
  readonly publicCourses: readonly CourseMasterRecord[];
  readonly selectedCompareSlugs?: readonly string[];
}): CareerCounselorReply {
  const rawPrompt = input.prompt.trim();
  const lower = rawPrompt.toLowerCase();
  const isHinglish =
    input.preferredLanguage === 'hinglish' || detectHinglishInput(rawPrompt);
  const lang: AiLanguagePreference = isHinglish ? 'hinglish' : 'en';
  const courses = input.publicCourses;

  // Detect explicit course mentions
  const mentionedCourses = courses.filter((c) => {
    const tokens = [
      c.slug.replace(/-/g, ' '),
      c.name.toLowerCase(),
      c.fullForm?.toLowerCase() ?? '',
      c.code?.toLowerCase() ?? '',
    ].filter((t) => t.length >= 3);
    return tokens.some((tok) => lower.includes(tok));
  });

  // 1. Course Comparison (explicit compare query)
  const isComparisonQuery =
    /\b(compare|comparison|vs|versus|difference|farq|antar|behtar kaunsa|ya)\b/i.test(
      lower
    ) &&
    (mentionedCourses.length >= 2 ||
      /course\s*comparison|compare\s+courses/i.test(lower) ||
      (/\b(compare|comparison|vs|versus)\b/i.test(lower) &&
        (input.selectedCompareSlugs?.length ?? 0) >= 2));

  if (isComparisonQuery) {
    const compareSlugs =
      mentionedCourses.length >= 2
        ? mentionedCourses.slice(0, 3).map((c) => c.slug)
        : input.selectedCompareSlugs && input.selectedCompareSlugs.length >= 2
          ? input.selectedCompareSlugs
          : findCoursesMatchingKeywords(
              courses,
              [['tallyprime', 'ultimate'], ['cae'], ['adfa']],
              3
            ).map((c) => c.slug);
    const comparisonItems = buildCourseComparisonMatrix(compareSlugs, courses);
    const recommended = comparisonItems
      .map((item) => courses.find((c) => c.slug === item.slug))
      .filter((c): c is CourseMasterRecord => Boolean(c));

    return {
      detectedLanguage: lang,
      intentId: 'COURSE_COMPARISON',
      domainKey: 'COMPARISON',
      headline: isHinglish
        ? 'Side-by-Side Course Comparison (Verified Catalogue)'
        : 'Side-by-Side Course Comparison (Verified Catalogue)',
      answerText: isHinglish
        ? `Maine aapke liye ${comparisonItems.map((i) => i.name).join(' vs ')} ka verified comparison tayar kiya hai. Online fee, duration, aur optional classroom details niche compare karein:`
        : `Here is a verified side-by-side comparison of ${comparisonItems.map((i) => i.name).join(' vs ')} directly from Empower Educare’s official 20-course catalogue:`,
      bulletPoints: comparisonItems.map(
        (item) =>
          `${item.name} — Online Fee: ${item.onlineFeeLabel} · Duration: ${item.durationLabel} · Optional Classroom: ${item.classroomLabel}`
      ),
      recommendedCourses: recommended,
      careerPathway: [
        {
          stage: 'Step 1',
          title: isHinglish ? 'Goal aur Time Decide Karein' : 'Match Timeline & Goal',
          detail: isHinglish
            ? 'Short skill upgrade (1.5–3 months) ya complete career track (6–12 months) chunein.'
            : 'Choose between a focused skill track (1.5–3 months) or a comprehensive career diploma (6–12 months).',
        },
        {
          stage: 'Step 2',
          title: isHinglish ? 'Practical Lab & LMS Practice' : 'Hands-on Practical & LMS Labs',
          detail: isHinglish
            ? 'Har module ke saath assignments aur self-practice tests complete karein.'
            : 'Complete module assignments, practical lab exercises, and online assessments.',
        },
        {
          stage: 'Step 3',
          title: isHinglish ? 'Counselor Verification' : 'Confirm Batch & Fee Plan',
          detail: isHinglish
            ? 'Apna preferred mode (Online / Varanasi Classroom / Hybrid) confirm karein.'
            : 'Request a counselor callback to confirm current batch timings and installment options.',
        },
      ],
      comparisonItems,
      suggestedFollowUps: isHinglish
        ? [
            'Kya installment facility available hai?',
            'Online aur Varanasi Classroom mein kya antar hai?',
            'Admission process step-by-step batayein',
          ]
        : [
            'Is installment facility available for paying course fees?',
            'Tell me about Optional Varanasi Classroom training at Nichibagh',
            'What is the step-by-step admission process at Empower Educare?',
          ],
      actionLink: { label: 'Open Full Comparator', path: '/career-counselor' },
    };
  }

  // 2. Contact & Varanasi Center Location
  if (
    /\b(address|location|nichibagh|varanasi\s*center|where\s*is|contact|helpline|phone|whatsapp\s*number|kahan\s*hai|kaha\s*hai|pata|map|campus\s*address)\b|पता|कहाँ|वाराणसी/i.test(
      rawPrompt
    )
  ) {
    return {
      detectedLanguage: lang,
      intentId: 'CONTACT_VARANASI_LOCATION',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Empower Educare — Nichibagh, Varanasi Center & Helpline'
        : 'Empower Educare — Nichibagh, Varanasi Center & Contact',
      answerText: isHinglish
        ? 'Aap humein Nichibagh, Varanasi campus par visit kar sakte hain ya direct official WhatsApp/Phone helpline par connect kar sakte hain:'
        : 'You are welcome to visit our Varanasi training center or connect directly with our verified admissions desk:',
      bulletPoints: [
        `Campus Address: Empower Educare India Pvt. Ltd. / IFAP Institute (Est. 2003), ${BRAND_CONTACT.campusArea}.`,
        `Primary WhatsApp & Admissions Helpline: ${BRAND_CONTACT.primaryWhatsApp.display}.`,
        `Secondary Student Support Helpline: ${BRAND_CONTACT.secondaryWhatsApp.display}.`,
        isHinglish
          ? 'Campus visit se pehle landmark aur counseling slot confirm karne ke liye WhatsApp par message bhej sakte hain.'
          : 'Message our Primary WhatsApp desk before visiting to confirm campus landmarks and counseling timings.',
      ],
      recommendedCourses: [],
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Nichibagh Varanasi mein optional classroom training kaise hoti hai?',
            'Kya free counseling session ya free practice test try kar sakte hain?',
            'Admission process step-by-step batayein',
          ]
        : [
            'Tell me about Optional Varanasi Classroom training at Nichibagh',
            'Can I book a free counseling session or try free practice tests first?',
            'What is the step-by-step admission process at Empower Educare?',
          ],
      actionLink: { label: 'Open Contact Page', path: '/contact' },
    };
  }

  // 3. Installment Facility
  if (
    /\b(installment|instalment|emi|kisht|kist|part\s*payment|split\s*fee|monthly\s*fee|two\s*installments|three\s*installments)\b|किस्त/i.test(
      rawPrompt
    )
  ) {
    const longTracks = findCoursesMatchingKeywords(
      courses,
      [['adfa'], ['adca'], ['cae'], ['tallyprime', 'ultimate']],
      3
    );
    return {
      detectedLanguage: lang,
      intentId: 'INSTALLMENT_FACILITY',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Installment Facility & Official Fee Receipt Tracking'
        : 'Flexible Fee Installment Facility & Receipt Tracking',
      answerText: isHinglish
        ? 'Haan! Empower Educare mein students ki suvidha ke liye structured installment options aur transparent digital fee receipts available hain:'
        : 'Yes! Empower Educare offers transparent one-time and multi-installment fee plans with official printable fee receipts:',
      bulletPoints: [
        isHinglish
          ? 'Payment Plan Options: Admission ya Pay Now form par aap One-Time Full Payment, 2 Installments, ya 3 Installments preference choose kar sakte hain.'
          : 'Plan Options: Choose One-Time Full Payment, 2 Installments, or 3 Installments preference during Admission or Online Fee Payment.',
        isHinglish
          ? 'Fee Separation: Online Course Fee aur Optional Varanasi Classroom Training Fee hamesha alag-alag aur transparent dikhayi jaati hai.'
          : 'Transparent Separation: Online Course Fees and Optional Varanasi Classroom Training Fees are always listed separately.',
        isHinglish
          ? 'Official Receipt & Schedule: Har payment par unique Receipt Number, paid vs remaining balance, aur upcoming due dates ke saath QR-verified PDF receipt milti hai.'
          : 'Official PDF Receipts: Every payment generates a QR-verified receipt displaying installment number, amount paid, balance due, and next due date.',
      ],
      recommendedCourses: longTracks,
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Empower Educare ke courses ki online fee kitni hai?',
            'Kya scholarships, coupon codes ya student offers available hain?',
            'Admission process step-by-step batayein',
          ]
        : [
            'What are the verified online course fees across Empower Educare courses?',
            'Are there any scholarships, coupon codes, or student offers available?',
            'What is the step-by-step admission process at Empower Educare?',
          ],
      actionLink: { label: 'Go to Pay Fees / Plans', path: '/pay-now' },
    };
  }

  // 4. Scholarships & Offers / Coupons
  if (
    /\b(scholarship|offer|offers|discount|coupon|promo|empower10|student50|career15|empower500|concession|merit)\b|छूट|स्कॉलरशिप/i.test(
      rawPrompt
    )
  ) {
    return {
      detectedLanguage: lang,
      intentId: 'SCHOLARSHIPS_OFFERS',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Verified Scholarships, Offers & Active Coupon Codes'
        : 'Verified Scholarships, Student Offers & Active Coupons',
      answerText: isHinglish
        ? 'Empower Educare mein merit scholarship notices aur verified promo codes available hain—koi hidden charge nahi hota:'
        : 'Empower Educare runs transparent promotional coupons and merit scholarship opportunities across courses and e-books:',
      bulletPoints: [
        isHinglish
          ? 'Career Course Offer: Eligible course enrollments par verified promo code EMPOWER500 (Flat ₹500 off) applicable terms ke saath use kar sakte hain.'
          : 'Course Enrollment Code: EMPOWER500 offers Flat ₹500 off eligible career course enrollments (subject to official validity terms).',
        isHinglish
          ? 'Books & e-Books Store Offers: EMPOWER10 (10% off e-books), STUDENT50 (Flat ₹50 off on ₹299+ order), aur CAREER15 (15% off 2+ e-books bundle).'
          : 'e-Books Store Coupons: Use EMPOWER10 (10% off), STUDENT50 (Flat ₹50 off orders ₹299+), or CAREER15 (15% off 2+ e-books bundle).',
        isHinglish
          ? 'Merit & Batch Updates: Latest scholarship test dates aur festive batch offers ke liye /updates page check karein ya counselor se puchein.'
          : 'Merit & Batch Notices: Check the Official Updates page for announced scholarship test dates and seasonal batch offers.',
      ],
      recommendedCourses: [],
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Empower Educare ke courses ki online fee kitni hai?',
            'Kya course fees installments (kisht) mein pay kar sakte hain?',
            'Empower Educare Books aur e-Books store ke baare mein batayein',
          ]
        : [
            'What are the verified online course fees across Empower Educare courses?',
            'Is installment facility available for paying course fees?',
            'Tell me about Empower Educare Books & e-Books Store by Ashish Verma',
          ],
      actionLink: { label: 'Check Official Updates', path: '/updates' },
    };
  }

  // 5. Certification & Validity (STRICTLY ISO 9001:2015 / IAF / MCA / MSME — ZERO NSDC)
  if (
    /\b(certificate|certification|validity|valid|iso|mca|msme|iaf|verify|verification|qr\s*code|authentic|recognized|recognition|nsdc)\b|सर्टिफिकेट|प्रमाणपत्र/i.test(
      rawPrompt
    )
  ) {
    return {
      detectedLanguage: lang,
      intentId: 'CERTIFICATION_VALIDITY',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Official Institutional Certification & Online QR Verification'
        : 'Institutional Certification, Credentials & QR Verification',
      answerText: isHinglish
        ? 'Course aur mandatory assessments complete karne par Empower Educare India Pvt. Ltd. (Est. 2003) ki taraf se QR-coded institutional certificate issue kiya jata hai:'
        : 'Upon completing your course modules and required assessments, Empower Educare India Pvt. Ltd. (Est. 2003) issues an official QR-verifiable institutional certificate:',
      bulletPoints: [
        isHinglish
          ? 'Institutional Credentials: ISO 9001:2015 Certified · IAF Accredited Quality Management · MCA (Ministry of Corporate Affairs) Incorporated · MSME Registered.'
          : 'Institutional Standing: ISO 9001:2015 Certified · IAF Quality Standards · MCA Registered Pvt. Ltd. · MSME Registered Institute (Est. 2003).',
        isHinglish
          ? '24×7 QR Online Verification: Har certificate par unique Certificate Number aur QR code hota hai jise koi bhi employer /verify page par verify kar sakta hai.'
          : 'Instant QR Verification: Every certificate carries a unique ID and scannable QR code verifiable online anytime via our /verify portal.',
        isHinglish
          ? 'Honest Scope Clarity: Ye ek institutional skill-training certificate hai (university degree ya sarkari guarantee nahi). Government exams jahan NIELIT CCC zaroori hota hai, wahan hamara CCC program exam preparation mein madad karta hai.'
          : 'Transparent Scope: Certificates recognize practical institutional skill training completed at Empower Educare (not a university degree). For exams requiring external certifications like NIELIT CCC, our CCC program builds syllabus readiness.',
      ],
      recommendedCourses: [],
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Module exams, assignments aur grading pattern kaisa hota hai?',
            'Admission process step-by-step batayein',
            'Kya job readiness, resume aur interview support milta hai?',
          ]
        : [
            'How do module exams, assignments, and assessments work?',
            'What is the step-by-step admission process at Empower Educare?',
            'Do you provide job readiness, resume, and interview support?',
          ],
      actionLink: { label: 'Verify a Certificate', path: '/verify' },
    };
  }

  // 6. Career Yatra dedicated program
  if (/\b(career\s*yatra|confusion\s*to\s*clarity|confused|clarity)\b|करियर यात्रा/i.test(rawPrompt)) {
    const cy = findCoursesMatchingKeywords(
      courses,
      [['career', 'yatra'], ['career', 'counselor'], ['personality']],
      3
    );
    return {
      detectedLanguage: lang,
      intentId: 'CAREER_YATRA',
      domainKey: 'COMMUNICATION_CAREER',
      headline: isHinglish
        ? 'Career Yatra: From Confusion to Clarity'
        : 'Career Yatra: From Confusion to Clarity',
      answerText: isHinglish
        ? 'Agar aap 10th/12th, college ya graduation ke baad career direction ko lekar confused hain, to "Career Yatra: From Confusion to Clarity" structured self-discovery aur practical roadmap ke liye design kiya gaya hai:'
        : 'Designed for students and young graduates feeling unsure about their career direction, "Career Yatra: From Confusion to Clarity" builds a structured personal roadmap:',
      bulletPoints: [
        ...cy.slice(0, 2).map(formatCourseFeeLine),
        isHinglish
          ? 'Covers: Strength & interest mapping, career stream selection, skill-gap planning, aur distraction-free study habits.'
          : 'Focus Areas: Self-assessment, career stream exploration, practical skill-gap roadmapping, and goal execution habits.',
        isHinglish
          ? 'Ideal Pairing: Career clarity ke baad aap Accounting (TallyPrime/CAE), Excel/MIS, ya Computer Diploma mein confidently enroll kar sakte hain.'
          : 'Ideal Pairing: Combine Career Yatra with a core job-skill track like TallyPrime, Excel Expert, or ADCA/CCC.',
      ],
      recommendedCourses: cy,
      careerPathway: [
        {
          stage: 'Stage 1',
          title: isHinglish ? 'Self-Discovery' : 'Self-Discovery',
          detail: isHinglish
            ? 'Apni strengths, interest aur realistic career options pehchanein.'
            : 'Identify strengths, learning style, and realistic domain options.',
        },
        {
          stage: 'Stage 2',
          title: isHinglish ? 'Skill Roadmap' : 'Actionable Skill Plan',
          detail: isHinglish
            ? '3 se 12 mahine ka practical skill aur certification plan banayein.'
            : 'Build a realistic 3-to-12-month skill-building plan.',
        },
        {
          stage: 'Stage 3',
          title: isHinglish ? 'Core Track Selection' : 'Core Skill Execution',
          detail: isHinglish
            ? 'Apne chosen career track par hands-on training shuru karein.'
            : 'Enroll into your matching accounting, analytics, or IT track.',
        },
      ],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Mere background ke hisab se sahi course kaise chunein?',
            'Kya free counseling session ya free practice test try kar sakte hain?',
            'Empower Educare ke courses ki online fee kitni hai?',
          ]
        : [
            'Help me choose the right course from your 20 official programs',
            'Can I book a free counseling session or try free practice tests first?',
            'What are the verified online course fees across Empower Educare courses?',
          ],
      actionLink: { label: 'View Career Yatra', path: '/courses/career-yatra' },
    };
  }

  // 7. Books & e-Books Store
  if (/\b(book|books|e-?book|ebooks|publication|author|ashish\s*verma|store|kitab|manual)\b|किताब|पुस्तक/i.test(rawPrompt)) {
    return {
      detectedLanguage: lang,
      intentId: 'BOOKS_EBOOKS_STORE',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Empower Educare Books & e-Books Store (By Ashish Verma)'
        : 'Empower Educare Books & e-Books Store',
      answerText: isHinglish
        ? 'Hamare Books & e-Books Store (/books) par Founder & Director Ashish Verma dwara likhi gayi 16 practical study books available hain:'
        : 'Our official Books & e-Books Store (/books) features 16 practical study guides authored by Founder & Director Ashish Verma:',
      bulletPoints: [
        isHinglish
          ? 'Topics Covered: TallyPrime & GST practical manuals, Advanced Excel formulas, MS Office, CCC & Computer Basics, Spoken English, aur Career Clarity.'
          : 'Subjects Covered: TallyPrime & GST manuals, Advanced Excel & MIS, MS Office, CCC & Computer Basics, Spoken English, and Career Growth.',
        isHinglish
          ? 'Active Store Coupons: Checkout par EMPOWER10 (10% off), STUDENT50 (Flat ₹50 off ₹299+), ya CAREER15 (15% off 2+ books) apply kar sakte hain.'
          : 'Active Store Coupons: Save at checkout with EMPOWER10 (10% off), STUDENT50 (₹50 off ₹299+), or CAREER15 (15% off 2+ e-books).',
        isHinglish
          ? 'Instant Access: Digital e-books order verification ke baad access ki ja sakti hain aur printed copies Varanasi desk/WhatsApp se order kar sakte hain.'
          : 'Formats: Digital e-books with instant cart checkout plus printed study manuals available via our Varanasi desk.',
      ],
      recommendedCourses: [],
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Enrolled students ko kaunse study materials aur AI study help milte hain?',
            'Kya scholarships, coupon codes ya student offers available hain?',
            'Courses ka syllabus aur practical modules kya-kya cover karte hain?',
          ]
        : [
            'What study materials, e-books, and AI study help do enrolled students get?',
            'Are there any scholarships, coupon codes, or student offers available?',
            'What syllabus and practical modules are covered in your courses?',
          ],
      actionLink: { label: 'Browse Books Store', path: '/books' },
    };
  }

  // 8. Study Materials & AI Help (Student Portal LMS)
  if (
    /\b(study\s*material|materials|notes|ppt|audio|notebooklm|ai\s*help|ai\s*study|drm|recorded|video|revision)\b|नोट्स|स्टडी मटेरियल/i.test(
      rawPrompt
    )
  ) {
    return {
      detectedLanguage: lang,
      intentId: 'STUDY_MATERIALS_AI_HELP',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Structured Study Materials & In-Portal AI Study Assistant'
        : 'Study Materials & Student Portal AI Study Help',
      answerText: isHinglish
        ? 'Har enrolled student ko Student Portal (LMS) mein multi-format study materials aur self-study AI assistance milti hai:'
        : 'Every enrolled learner receives structured multi-format study resources and an academic-integrity-safe AI Study Assistant inside the Student Portal:',
      bulletPoints: [
        isHinglish
          ? 'Included Digital Resources: Chapter-wise reading guides, View-Only PDF E-Books, Lecture Slides (PPTs), aur topic-wise audio summaries.'
          : 'Multi-Format Resources: Structured lesson reading guides, View-Only E-Books/PDFs, Lecture Slides (PPTs), and topic audio overviews.',
        isHinglish
          ? 'In-Portal AI Study Help: Concept explanations, 3-step revision guides, 3-question self-practice quiz drafts, aur live learning-gap pointers (English & Hinglish dono mein).'
          : 'Student AI Assistant: Get simplified concept explanations, revision plans, self-practice MCQs, and personalized learning-gap pointers in English or Hinglish.',
        isHinglish
          ? 'Academic Integrity: AI self-study help kabhi bhi official faculty evaluation, exam grades ya certificates ko replace ya modify nahi karti.'
          : 'Academic Integrity: AI study drafts are strictly for revision and never replace official faculty evaluation or alter exam scores.',
      ],
      recommendedCourses: [],
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Online learning aur Student Portal LMS kaise kaam karta hai?',
            'Module exams, assignments aur grading pattern kaisa hota hai?',
            'Empower Educare Books aur e-Books store ke baare mein batayein',
          ]
        : [
            'How does Online Learning work in the Empower Educare Student Portal?',
            'How do module exams, assignments, and assessments work?',
            'Tell me about Empower Educare Books & e-Books Store by Ashish Verma',
          ],
      actionLink: { label: 'Explore E-Learning Hub', path: '/e-learning' },
    };
  }

  // 9. Exam & Assessment Pattern
  if (
    /\b(exam|assessment|grading|marks|pass|passing|assignment|mcq|module\s*lock|progression|test\s*pattern)\b|परीक्षा|एग्जाम/i.test(
      rawPrompt
    )
  ) {
    return {
      detectedLanguage: lang,
      intentId: 'EXAM_ASSESSMENT_PATTERN',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Module Progression, Assignments & Online Exam Pattern'
        : 'Exam, Assignment & Module Assessment Pattern',
      answerText: isHinglish
        ? 'Empower Educare mein sirf videos dekhna kaafi nahi—practical skill mastery ke liye structured module-by-module assessment system hai:'
        : 'Empower Educare uses a structured module progression and practical assessment workflow so learners build genuine workplace proficiency:',
      bulletPoints: [
        isHinglish
          ? 'Step-by-Step Progression: Har module ke lessons, practical assignment submission, aur module MCQ check complete karne par agla module unlock hota hai.'
          : 'Sequential Module Mastery: Complete each module’s lessons, submit its practical assignment, and clear the module assessment to progress.',
        isHinglish
          ? 'Faculty Evaluation: Practical assignments aur lab exercises Empower Educare faculty dwara evaluate aur feedback ke saath grade kiye jaate hain.'
          : 'Official Faculty Grading: Practical assignments and final evaluations are reviewed directly by Empower Educare faculty.',
        isHinglish
          ? 'Final Certificate Eligibility: Required modules, assignments aur final assessment clear karne par QR-verified official certificate issue hota hai.'
          : 'Certification Criteria: Completing required modules and clearing the final evaluation unlocks your QR-verifiable institutional certificate.',
      ],
      recommendedCourses: [],
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Certificate ki validity aur online QR verification kaise hoti hai?',
            'Kya free counseling session ya free practice test try kar sakte hain?',
            'Online learning aur Student Portal LMS kaise kaam karta hai?',
          ]
        : [
            'Tell me about certification validity and QR online verification',
            'Can I book a free counseling session or try free practice tests first?',
            'How does Online Learning work in the Empower Educare Student Portal?',
          ],
      actionLink: { label: 'Try Free Practice Tests', path: '/free-tests' },
    };
  }

  // 10. Free Demo / Counseling / Practice Tests
  if (
    /\b(demo|trial|free\s*test|practice\s*test|free\s*counsel|counseling|counselling|callback|call\s*back|sample)\b|डेमो|काउंसलिंग/i.test(
      rawPrompt
    )
  ) {
    return {
      detectedLanguage: lang,
      intentId: 'FREE_DEMO_COUNSELING',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Free Practice Tests, Preview & Academic Counseling'
        : 'Free Practice Tests, Course Previews & Counseling',
      answerText: isHinglish
        ? 'Enroll karne se pehle aap bina kisi fee ke hamara teaching style, free practice tests, aur 1-on-1 counselor guidance try kar sakte hain:'
        : 'You can experience Empower Educare’s curriculum quality and speak with our Varanasi academic counselor before enrolling:',
      bulletPoints: [
        isHinglish
          ? 'Free Online Practice Tests (/free-tests): TallyPrime, GST, Advanced Excel aur CCC ke instant-explanation practice tests bilkul free attempt karein.'
          : 'Free Skill Readiness Tests (/free-tests): Try interactive TallyPrime, GST, Excel, and CCC practice tests with instant explanations at ₹0 cost.',
        isHinglish
          ? 'Free Course Previews: Har course detail page par verified syllabus outline, duration, fee separation aur sample module preview dekh sakte hain.'
          : 'Verified Syllabus Previews: Inspect full module breakdowns and transparent Online vs Classroom fees on every course page.',
        isHinglish
          ? 'Free Human Counseling: Isi chat widget ke "Callback" tab mein consent ke saath apna mobile number share karein ya +91 80812 11830 par WhatsApp karein.'
          : 'Free 1-on-1 Counseling: Switch to the Callback tab inside this widget or message +91 80812 11830 on WhatsApp for human guidance.',
      ],
      recommendedCourses: [],
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Admission process step-by-step batayein',
            'Empower Educare ke courses ki online fee kitni hai?',
            'Nichibagh Varanasi center ka address aur WhatsApp number kya hai?',
          ]
        : [
            'What is the step-by-step admission process at Empower Educare?',
            'What are the verified online course fees across Empower Educare courses?',
            'What is your Nichibagh, Varanasi center address and WhatsApp helpline?',
          ],
      actionLink: { label: 'Try Free Practice Tests', path: '/free-tests' },
    };
  }

  // 11. Varanasi Classroom Training
  if (
    /\b(classroom|offline|varanasi\s*class|in-?person|campus\s*class|lab\s*session|hybrid|physical\s*class)\b|क्लासरूम|ऑफलाइन/i.test(
      rawPrompt
    )
  ) {
    const classroomTracks = findCoursesMatchingKeywords(
      courses,
      [['tallyprime', 'ultimate'], ['cae'], ['adca']],
      3
    );
    return {
      detectedLanguage: lang,
      intentId: 'VARANASI_CLASSROOM',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Optional Varanasi Classroom Training (Nichibagh Campus)'
        : 'Optional Varanasi Classroom Training (Nichibagh)',
      answerText: isHinglish
        ? 'Online course ke saath aap chaahein to hamare Nichibagh, Varanasi center par Optional Classroom + Practical Computer Lab sessions bhi join kar sakte hain:'
        : 'Learners in or near Varanasi can optionally add in-person faculty guidance and practical computer lab training at our Nichibagh campus:',
      bulletPoints: [
        isHinglish
          ? '100% Optional & Transparently Separated: Online course khud mein complete hai; Classroom training ki fee hamesha alag se clearly mention hoti hai.'
          : 'Optional & Transparently Separated: Online courses are complete on their own; Optional Classroom fees are always kept separate.',
        isHinglish
          ? 'Practical Lab Batches: Morning (7:30–10:30 AM), Forenoon (10:30 AM–1:30 PM), Afternoon (2:00–5:00 PM), aur Evening (5:00–8:00 PM) timing preferences.'
          : 'Flexible Campus Batches: Morning, Forenoon, Afternoon, and Evening batch timing options at Nichibagh, Varanasi.',
        isHinglish
          ? 'Hands-On Faculty Support: Live TallyPrime, GST return practice, Excel dashboards, aur one-on-one doubt clearing lab mein.'
          : 'Guided Practical Labs: Live faculty supervision on TallyPrime vouchers, GST reconciliation, Excel dashboards, and lab assignments.',
      ],
      recommendedCourses: classroomTracks,
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Online learning aur Student Portal LMS kaise kaam karta hai?',
            'Nichibagh Varanasi center ka address aur WhatsApp number kya hai?',
            'Kya course fees installments (kisht) mein pay kar sakte hain?',
          ]
        : [
            'How does Online Learning work in the Empower Educare Student Portal?',
            'What is your Nichibagh, Varanasi center address and WhatsApp helpline?',
            'Is installment facility available for paying course fees?',
          ],
      actionLink: { label: 'Book Campus Visit / Enquiry', path: '/admissions?mode=Classroom' },
    };
  }

  // 12. Online Learning / LMS
  if (
    /\b(online\s*learning|online\s*course|online\s*mode|lms|student\s*portal|mobile\s*app|android\s*app|self-?paced|ghar\s*baithe)\b|ऑनलाइन/i.test(
      rawPrompt
    )
  ) {
    const topOnline = findCoursesMatchingKeywords(
      courses,
      [['tallyprime', 'ultimate'], ['excel'], ['ccc']],
      3
    );
    return {
      detectedLanguage: lang,
      intentId: 'ONLINE_LEARNING',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Online Learning & Empower Educare Student Portal (LMS)'
        : 'Online Learning via the Empower Educare Student Portal',
      answerText: isHinglish
        ? 'Aap India mein kahin se bhi 100% online padh sakte hain—Student Portal (LMS) aur Android app ke saath flexible learning milti hai:'
        : 'Study from anywhere at your own pace using Empower Educare’s dedicated Student Portal (LMS) and structured digital curriculum:',
      bulletPoints: [
        isHinglish
          ? '24×7 Portal Access: Enrollment ke baad aapko Student Portal credentials milte hain jahan modules, reading notes, PPTs, aur topic audios available rehte hain.'
          : '24×7 Structured Access: Enrolled students receive Student Portal access to modules, e-books/PDFs, slides, and topic audios.',
        isHinglish
          ? 'Doubt & Progress Tracking: Lesson progress tracker, faculty assignment feedback, online exams, aur built-in AI self-study assistant.'
          : 'Guided Progression: Track lesson completion, submit practical assignments for faculty review, and access AI self-study revision support.',
        isHinglish
          ? 'Digital Receipts & Certificates: Apne fee receipts, installment schedule, aur final QR-verified certificate portal se kabhi bhi download karein.'
          : 'All-in-One Records: View your fee schedule, download official PDF receipts, and access your verified certificate inside one portal.',
      ],
      recommendedCourses: topOnline,
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Enrolled students ko kaunse study materials aur AI study help milte hain?',
            'Nichibagh Varanasi mein optional classroom training kaise hoti hai?',
            'Admission process step-by-step batayein',
          ]
        : [
            'What study materials, e-books, and AI study help do enrolled students get?',
            'Tell me about Optional Varanasi Classroom training at Nichibagh',
            'What is the step-by-step admission process at Empower Educare?',
          ],
      actionLink: { label: 'Browse All 20 Courses', path: '/courses' },
    };
  }

  // 13. Admission Process
  if (
    /\b(admission|enroll|enrol|enrollment|join|register|registration|apply|kaise\s*join|dakhila)\b|एडमिशन|दाखिला/i.test(
      rawPrompt
    )
  ) {
    return {
      detectedLanguage: lang,
      intentId: 'ADMISSION_PROCESS',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Step-by-Step Admission Process (Online & Varanasi)'
        : 'Simple 4-Step Admission Process',
      answerText: isHinglish
        ? 'Empower Educare mein admission process bilkul simple, transparent aur 100% digital-friendly hai:'
        : 'Enrolling at Empower Educare takes just 4 transparent steps—online from anywhere or at our Nichibagh, Varanasi desk:',
      bulletPoints: [
        isHinglish
          ? 'Step 1 — Course & Mode Chunein: 20 verified courses mein se apna program aur mode (Online / Varanasi Classroom / Hybrid) select karein.'
          : 'Step 1 — Pick Your Course & Mode: Select from our 20 verified courses and choose Online, Optional Varanasi Classroom, or Hybrid.',
        isHinglish
          ? 'Step 2 — Admission Form Bharein (/admissions): Apna basic contact detail aur qualification submit karein (sensitive Aadhaar/PAN number online upload karne ki zaroorat nahi).'
          : 'Step 2 — Submit Admission Form (/admissions): Fill in your name, contact, qualification, and preferred payment plan (no sensitive gov ID numbers required online).',
        isHinglish
          ? 'Step 3 — Fee Payment & Receipt: Official UPI/Bank ya Pay Now desk se One-Time ya Installment fee pay karein aur turant official Fee Receipt download karein.'
          : 'Step 3 — Fee Payment & Official Receipt: Pay via verified UPI/Bank on /pay-now (One-Time or Installment) and get an instant printable Fee Receipt.',
        isHinglish
          ? 'Step 4 — LMS Activation: Verification ke baad aapka Student ID, batch timing aur Student Portal access activate ho jata hai.'
          : 'Step 4 — Portal & Batch Activation: Once verified, receive your Student ID, batch timing confirmation, and full Student Portal LMS access.',
      ],
      recommendedCourses: [],
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Empower Educare ke courses ki online fee kitni hai?',
            'Kya course fees installments (kisht) mein pay kar sakte hain?',
            'Kya scholarships, coupon codes ya student offers available hain?',
          ]
        : [
            'What are the verified online course fees across Empower Educare courses?',
            'Is installment facility available for paying course fees?',
            'Are there any scholarships, coupon codes, or student offers available?',
          ],
      actionLink: { label: 'Start Admission Form', path: '/admissions?source=ai-career-counselor' },
    };
  }

  // 14. Course Fees (Verified Catalogue Overview)
  if (
    /\b(fee|fees|price|cost|kitna\s*paisa|kitni\s*fee|charges|tuition|affordable|budget)\b|फीस|शुल्क/i.test(
      rawPrompt
    )
  ) {
    const sampleCourses =
      mentionedCourses.length > 0
        ? mentionedCourses.slice(0, 3)
        : findCoursesMatchingKeywords(
            courses,
            [
              ['boc'],
              ['ccc'],
              ['tallyprime', 'ultimate'],
              ['excel'],
              ['cae'],
              ['adfa'],
            ],
            4
          );

    const verifiedFees = courses
      .map((c) => c.commercial.onlineCourseFeeInr)
      .filter((f): f is number => typeof f === 'number' && f > 0);
    const minFee = verifiedFees.length ? Math.min(...verifiedFees) : 499;
    const maxFee = verifiedFees.length ? Math.max(...verifiedFees) : 4999;

    return {
      detectedLanguage: lang,
      intentId: 'COURSE_FEES',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Verified Online Course Fees (Transparent Fee Separation)'
        : 'Verified Online Course Fees (Transparent Catalogue)',
      answerText: isHinglish
        ? `Empower Educare ke verified online courses ${formatInr(minFee) ?? '₹499'} se lekar ${formatInr(maxFee) ?? '₹4,999'} tak transparent fees par available hain. Optional Varanasi Classroom fee alag se rakhi gayi hai:`
        : `Verified Online Course Fees across Empower Educare’s 20 official courses range from ${formatInr(minFee) ?? '₹499'} to ${formatInr(maxFee) ?? '₹4,999'}, always kept strictly separate from Optional Varanasi Classroom training:`,
      bulletPoints: [
        ...sampleCourses.map(formatCourseFeeLine),
        isHinglish
          ? 'Installment & Offers: 2/3 installment preference aur eligible promo codes (jaise EMPOWER500) ke saath official QR-verified fee receipt milti hai.'
          : 'Installments & Receipts: Flexible 2/3 installment plans and eligible promo codes (e.g., EMPOWER500) come with official printable PDF receipts.',
      ],
      recommendedCourses: sampleCourses.slice(0, 3),
      careerPathway: [],
      comparisonItems: buildCourseComparisonMatrix(
        sampleCourses.slice(0, 3).map((c) => c.slug),
        courses
      ),
      suggestedFollowUps: isHinglish
        ? [
            'Kya course fees installments (kisht) mein pay kar sakte hain?',
            'Kya scholarships, coupon codes ya student offers available hain?',
            'TallyPrime Ultimate, CAE aur ADFA compare karke batayein',
          ]
        : [
            'Is installment facility available for paying course fees?',
            'Are there any scholarships, coupon codes, or student offers available?',
            'Compare TallyPrime Ultimate vs CAE vs ADFA',
          ],
      actionLink: { label: 'View All Course Fees', path: '/courses' },
    };
  }

  // 15. Syllabus & Practical Curriculum
  if (/\b(syllabus|curriculum|modules|topics|kya\s*padhate|kya\s*sikhaya|course\s*content)\b|सिलेबस|पाठ्यक्रम/i.test(rawPrompt)) {
    const targetCourses =
      mentionedCourses.length > 0
        ? mentionedCourses.slice(0, 2)
        : findCoursesMatchingKeywords(
            courses,
            [['tallyprime', 'ultimate'], ['excel'], ['adca']],
            3
          );

    const syllabusBullets: string[] = [];
    for (const c of targetCourses) {
      const modTitles = c.academic.modules
        .slice(0, 3)
        .map((m) => m.title)
        .filter(Boolean);
      const modSummary =
        modTitles.length > 0
          ? modTitles.join(', ')
          : `${c.academic.moduleCount ?? 'Structured'} practical modules`;
      syllabusBullets.push(`${c.name}: ${modSummary}.`);
    }
    syllabusBullets.push(
      isHinglish
        ? 'Har course mein practical workflows, AI productivity concepts, aur module-wise assessments shaamil hote hain.'
        : 'Every course blends real workplace practicals, modern AI-era productivity workflows, and module-wise assessments.'
    );

    return {
      detectedLanguage: lang,
      intentId: 'SYLLABUS',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? 'Verified Syllabus & Practical Module Highlights'
        : 'Verified Syllabus & Practical Module Breakdown',
      answerText: isHinglish
        ? 'Har course ka complete module-wise syllabus uske Course Detail page par verified hai. Kuch popular tracks ke key modules niche dekhein:'
        : 'Each of our 20 programs publishes a verified module-by-module syllabus on its course page. Here are highlights from top tracks:',
      bulletPoints: syllabusBullets,
      recommendedCourses: targetCourses,
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Enrolled students ko kaunse study materials aur AI study help milte hain?',
            'Module exams, assignments aur grading pattern kaisa hota hai?',
            'Empower Educare ke courses ki online fee kitni hai?',
          ]
        : [
            'What study materials, e-books, and AI study help do enrolled students get?',
            'How do module exams, assignments, and assessments work?',
            'What are the verified online course fees across Empower Educare courses?',
          ],
      actionLink: { label: 'Explore Course Syllabi', path: '/courses' },
    };
  }

  // 16. Job & Interview Support
  if (
    /\b(placement|job\s*support|interview|resume|cv|hiring|naukri|salary|vacancy|jobs\s*page|placement\s*cell)\b|नौकरी|इंटरव्यू|प्लेसमेंट/i.test(
      rawPrompt
    )
  ) {
    const jobReadyCourses = findCoursesMatchingKeywords(
      courses,
      [['cae'], ['tallyprime', 'ultimate'], ['excel']],
      3
    );
    return {
      detectedLanguage: lang,
      intentId: 'JOB_INTERVIEW_SUPPORT',
      domainKey: 'COMMUNICATION_CAREER',
      headline: isHinglish
        ? 'Job Readiness, Resume & Interview Preparation Support'
        : 'Job Readiness, Resume & Interview Support',
      answerText: isHinglish
        ? 'Empower Educare practical skill-building ke saath career readiness aur interview preparation mein students ko guide karta hai (bina kisi jhoothe job guarantee daawe ke):'
        : 'Empower Educare supports learners with practical job-readiness tools, interview preparation, and regional hiring visibility—always transparently without false job guarantees:',
      bulletPoints: [
        isHinglish
          ? 'Placement Readiness Hub (/jobs): Regional Varanasi accounting, billing, MIS aur office openings ki jankari aur interactive interview readiness checklist.'
          : 'Jobs & Readiness Hub (/jobs): Explore regional accounting/MIS employer openings and use our interactive job-readiness checklist.',
        isHinglish
          ? 'Practical Portfolio: TallyPrime GST files, Excel MIS dashboards, aur faculty-reviewed assignments interview mein aapki practical skill prove karte hain.'
          : 'Skill Proof for Interviews: Real TallyPrime GST billing workflows, Excel MIS dashboards, and practical assignments prepare you for technical rounds.',
        isHinglish
          ? 'Communication & Confidence: Spoken English aur Personality Development programs interview presentation aur workplace communication improve karte hain.'
          : 'Soft-Skills Backing: Pair technical courses with Spoken English or Personality Development for stronger interview confidence.',
      ],
      recommendedCourses: jobReadyCourses,
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Accounting, Excel aur computer courses ke baad kaunse career options hain?',
            'TallyPrime Ultimate, CAE aur ADFA compare karke batayein',
            'Kya free counseling session ya free practice test try kar sakte hain?',
          ]
        : [
            'What career options and job roles do accounting, Excel & IT skills prepare for?',
            'Compare TallyPrime Ultimate vs CAE vs ADFA',
            'Can I book a free counseling session or try free practice tests first?',
          ],
      actionLink: { label: 'Open Jobs & Readiness Hub', path: '/jobs' },
    };
  }

  // 17. Working Professionals & Business Owners
  if (
    /\b(working\s*professional|business\s*owner|shop|vyapar|entrepreneur|part-?time|job\s*ke\s*saath|office\s*wala|manager|upgrade)\b|बिजनेस|व्यापार|नौकरीपेशा/i.test(
      rawPrompt
    )
  ) {
    const proCourses = findCoursesMatchingKeywords(
      courses,
      [['tallyprime', 'taxation'], ['excel'], ['digital', 'marketing'], ['hr', 'management']],
      3
    );
    return {
      detectedLanguage: lang,
      intentId: 'WORKING_PROFESSIONALS_BUSINESS',
      domainKey: 'EXCEL_ANALYTICS',
      headline: isHinglish
        ? 'Working Professionals & Business Owners ke liye Focused Tracks'
        : 'Flexible Upskilling for Working Professionals & Business Owners',
      answerText: isHinglish
        ? 'Agar aap job kar rahe hain ya apna business chala rahe hain, to aap 100% self-paced Online LMS ya Evening Varanasi lab batches ke saath practical skills upgrade kar sakte hain:'
        : 'Busy professionals and business owners can upskill smoothly through self-paced 24×7 Online LMS modules or Evening Varanasi lab batches:',
      bulletPoints: [
        ...proCourses.map(formatCourseFeeLine),
        isHinglish
          ? 'Business Owners ke liye: GST return control, TallyPrime billing/inventory tracking, aur Digital Marketing / Sales Management practical skill control dete hain.'
          : 'For Business Owners: Gain direct command over TallyPrime inventory/GST compliance, Excel reporting, and Digital Marketing.',
        isHinglish
          ? 'Working Executives ke liye: Advanced Excel MIS dashboards, Taxation Expert, ya HR/Sales certificates daily workplace efficiency badhate hain.'
          : 'For Working Executives: Upgrade reporting speed with Excel Expert, GST Taxation workflows, or focused 3-month HR/Sales certifications.',
      ],
      recommendedCourses: proCourses,
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Online learning aur Student Portal LMS kaise kaam karta hai?',
            'Kya course fees installments (kisht) mein pay kar sakte hain?',
            'Admission process step-by-step batayein',
          ]
        : [
            'How does Online Learning work in the Empower Educare Student Portal?',
            'Is installment facility available for paying course fees?',
            'What is the step-by-step admission process at Empower Educare?',
          ],
    };
  }

  // 18. Beginners (No Prior Computer / Accounting Background)
  if (
    /\b(no\s*background|no\s*prior|zero\s*knowledge|zero\s*experience|complete\s*beginner|non-?commerce|arts\s*student|science\s*student|first\s*time|bilkul\s*naya|shuruat|basic\s*se)\b|शुरुआत|नया|बिना किसी अनुभव/i.test(
      rawPrompt
    )
  ) {
    const starterCourses = findCoursesMatchingKeywords(
      courses,
      [['boc'], ['tallyprime', 'essentials'], ['office'], ['ccc']],
      3
    );
    return {
      detectedLanguage: lang,
      intentId: 'BEGINNERS_NO_BACKGROUND',
      domainKey: 'COMPUTER_GOVT',
      headline: isHinglish
        ? 'Complete Beginners ke liye Step-by-Step Shuruat'
        : 'Beginner-Friendly Starting Tracks (Zero Prior Experience Needed)',
      answerText: isHinglish
        ? 'Bilkul chinta na karein! Hamare foundation courses zero computer ya non-commerce background wale learners ke liye bilkul scratch se shuru hote hain:'
        : 'No prior computer or accounting background is required! Our foundation programs start right from absolute basics with guided practice:',
      bulletPoints: [
        ...starterCourses.map(formatCourseFeeLine),
        isHinglish
          ? 'Computer Zero se Seekhna Ho: AI Powered BOC (₹499, 3 months) ya CCC (₹599, 3 months) se keyboard, Windows, Office aur Internet fluency banayein.'
          : 'Starting Computer from Scratch: Begin with AI Powered BOC or CCC to build everyday PC, Office, and digital confidence.',
        isHinglish
          ? 'Non-Commerce Learners ke liye Accounting: TallyPrime Essentials ya BasicPro bilkul simple accounting rules se step-by-step sikhata hai.'
          : 'Accounting for Non-Commerce Learners: TallyPrime Essentials or BasicPro introduces bookkeeping concepts in simple, practical steps.',
      ],
      recommendedCourses: starterCourses,
      careerPathway: [
        {
          stage: 'Step 1',
          title: isHinglish ? 'Digital Basics (BOC / CCC)' : 'Build Digital Basics (BOC / CCC)',
          detail: isHinglish
            ? 'Computer chalana, typing, files aur internet confidence banayein.'
            : 'Master everyday operating systems, office files, and online tools.',
        },
        {
          stage: 'Step 2',
          title: isHinglish ? 'Office ya Accounting Foundation' : 'Add Core Office or Accounting',
          detail: isHinglish
            ? 'MS Office Expert ya TallyPrime BasicPro se practical office work seekhein.'
            : 'Move into MS Office Expert or TallyPrime BasicPro with practical labs.',
        },
        {
          stage: 'Step 3',
          title: isHinglish ? 'Job-Ready Specialization' : 'Specialize for Your Target Role',
          detail: isHinglish
            ? 'Advanced Excel ya TallyPrime GST Taxation se profile strong karein.'
            : 'Progress to Excel Expert or GST Taxation as your confidence grows.',
        },
      ],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            '12th pass student ke liye ADCA ya CCC mein kaunsa sahi rahega?',
            'Empower Educare ke courses ki online fee kitni hai?',
            'Kya free counseling session ya free practice test try kar sakte hain?',
          ]
        : [
            'Best beginner computer course for government exam prep?',
            'What are the verified online course fees across Empower Educare courses?',
            'Can I book a free counseling session or try free practice tests first?',
          ],
    };
  }

  // 19. Course Selection / General Choosing Help
  if (
    /\b(course\s*selection|choose\s*the\s*right|which\s*course|sahi\s*course|kaunsa\s*course\s*best|20\s*official|all\s*courses|course\s*list|recommend)\b|कौनसा कोर्स|कोर्स चुनें/i.test(
      rawPrompt
    ) &&
    !/\b(tally|gst|excel|mis|ccc|adca|b\.?com|spoken|english)\b/i.test(lower)
  ) {
    const popularFour = findCoursesMatchingKeywords(
      courses,
      [['tallyprime', 'ultimate'], ['excel'], ['ccc'], ['career', 'yatra']],
      3
    );
    return {
      detectedLanguage: lang,
      intentId: 'COURSE_SELECTION',
      domainKey: 'GENERAL',
      headline: isHinglish
        ? '20 Official Courses mein se Apna Best Track Chunein'
        : 'How to Choose from Our 20 Official Courses',
      answerText: isHinglish
        ? 'Apna sahi course chunna aasan hai! Niche 4 main career tracks dekhein, ya upar "3-Step Finder" tap karke 30 seconds mein personalized match payein:'
        : 'Picking the right program starts with your goal. Here are our 4 verified tracks—or tap "3-Step Finder" above for an instant personalized match:',
      bulletPoints: [
        isHinglish
          ? 'Accounting & Taxation (Commerce / Business): TallyPrime Essentials/BasicPro/Ultimate, GST Taxation Expert, CAE (8m), aur ADFA (12m).'
          : 'Accounting & GST: TallyPrime Essentials/BasicPro/Ultimate, Taxation Expert, CAE (8m), and ADFA (12m).',
        isHinglish
          ? 'Excel & Office Productivity: AI Powered MS Office Expert (3m) aur AI Powered Excel Expert (3m).'
          : 'Office & Analytics: AI Powered MS Office Expert (3m) and AI Powered Excel Expert (3m).',
        isHinglish
          ? 'Computer & Govt Exam Prep: BOC (3m), CCC (3m), DCA (6m), aur ADCA (12m).'
          : 'Computer & Govt Exam Prep: BOC (3m), CCC (3m), DCA (6m), and ADCA (12m).',
        isHinglish
          ? 'Career, Communication & Management: Career Yatra, Spoken English, Personality Development, Digital Marketing, HR & Sales.'
          : 'Communication & Management: Career Yatra, Spoken English, Personality Development, Digital Marketing, HR & Sales.',
      ],
      recommendedCourses: popularFour,
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'B.Com ke baad TallyPrime aur GST ke liye kaunsa course best hai?',
            'Main beginner hoon, computer ya accounting ka zero experience hai—kahan se shuru karoon?',
            'Empower Educare ke courses ki online fee kitni hai?',
          ]
        : [
            'Which TallyPrime & GST course is best after B.Com?',
            'I am a complete beginner with no computer or accounting background. Where should I start?',
            'What are the verified online course fees across Empower Educare courses?',
          ],
      actionLink: { label: 'Explore All 20 Courses', path: '/courses' },
    };
  }

  // 20. Career Options overview
  if (
    /\b(career\s*options|career\s*scope|scope|job\s*roles|what\s*can\s*i\s*become|future\s*after)\b|करियर ऑप्शन/i.test(
      rawPrompt
    ) &&
    !/\b(tally|gst|excel|ccc|adca)\b/i.test(lower)
  ) {
    const careerSample = findCoursesMatchingKeywords(
      courses,
      [['cae'], ['excel'], ['adca']],
      3
    );
    return {
      detectedLanguage: lang,
      intentId: 'CAREER_OPTIONS',
      domainKey: 'COMMUNICATION_CAREER',
      headline: isHinglish
        ? 'Practical Skills ke Saath Realistic Career Pathways'
        : 'Career Pathways Across Accounting, Analytics & IT',
      answerText: isHinglish
        ? 'Empower Educare ke practical skill programs aapko alag-alag office, finance aur digital roles ke liye ready karne mein madad karte hain (skill performance ke basis par, bina job guarantee daawe ke):'
        : 'Practical training builds workplace competence for diverse roles across business, accounting, and operations (outcomes depend on individual effort; no job guarantee):',
      bulletPoints: [
        isHinglish
          ? 'Accounting & GST Track (TallyPrime / CAE / ADFA): Accounts Executive, GST Billing Operator, Junior Accountant, Audit Assistant.'
          : 'Accounting & GST (TallyPrime / CAE / ADFA): Accounts Executive, Billing Specialist, GST Assistant, Junior Accountant.',
        isHinglish
          ? 'Excel & Office Track (Excel Expert / MS Office): MIS Reporting Executive, Back-Office Coordinator, Data Operations Assistant.'
          : 'Excel & Office (Excel Expert / MS Office): MIS Executive, Operations Coordinator, Business Reporting Assistant.',
        isHinglish
          ? 'Computer & Digital Track (CCC / ADCA / Digital Marketing): Computer Operator, Office Admin Assistant, Digital Marketing Coordinator.'
          : 'Computer & Digital (CCC / ADCA / Digital Marketing): Office Computer Operator, Admin Executive, Digital Marketing Associate.',
      ],
      recommendedCourses: careerSample,
      careerPathway: [],
      comparisonItems: [],
      suggestedFollowUps: isHinglish
        ? [
            'Kya job readiness, resume aur interview support milta hai?',
            'Career Yatra: From Confusion to Clarity course mein kya sikhaya jata hai?',
            'TallyPrime Ultimate, CAE aur ADFA compare karke batayein',
          ]
        : [
            'Do you provide job readiness, resume, and interview support?',
            'What is the Career Yatra: From Confusion to Clarity program?',
            'Compare TallyPrime Ultimate vs CAE vs ADFA',
          ],
    };
  }

  // Domain 1: Accounting, TallyPrime, GST, Taxation, B.Com, Finance
  if (
    /\b(tally|gst|tax|tds|account|b\.?com|commerce|billing|audit|adfa|cae|balance sheet|finance|voucher|hisab)\b|टैली|जीएसटी|अकाउंट/i.test(
      rawPrompt
    )
  ) {
    const matched = findCoursesMatchingKeywords(
      courses,
      [['tallyprime', 'ultimate'], ['cae'], ['adfa'], ['tallyprime']],
      3
    );
    const recommended = matched.length ? matched : courses.slice(0, 2);
    const comparisonItems = buildCourseComparisonMatrix(
      recommended.slice(0, 2).map((c) => c.slug),
      courses
    );

    return {
      detectedLanguage: lang,
      intentId: 'ACCOUNTING_GST',
      domainKey: 'ACCOUNTING_GST',
      headline: isHinglish
        ? 'Accounting, TallyPrime & GST Career Pathway'
        : 'Accounting, TallyPrime & GST Career Pathway',
      answerText: isHinglish
        ? 'Commerce students, B.Com graduates aur business accounting learners ke liye practical TallyPrime + GST + TDS training sabse strong foundation deti hai. Focused upskilling ke liye TallyPrime track aur complete 8–12 month career readiness ke liye CAE / ADFA options compare karein:'
        : 'For B.Com students, graduates, and aspiring accounts executives, hands-on TallyPrime with GST, TDS, and business accounting builds practical workplace readiness. Compare focused TallyPrime tracks or comprehensive CAE / ADFA diplomas below:',
      bulletPoints: [
        ...recommended.map(formatCourseFeeLine),
        isHinglish
          ? 'Core Practicals: Voucher entries, GSTR-1/3B reconciliation, E-Invoicing, TDS compliance, aur Bank Reconciliation.'
          : 'Core Practicals: Vouchers, inventory, GSTR-1/3B reconciliation, e-invoicing, TDS workflows, and bank reconciliation.',
      ],
      recommendedCourses: recommended,
      careerPathway: [
        {
          stage: 'Stage 1 · Foundation',
          title: isHinglish ? 'Practical Accounting & TallyPrime Basics' : 'Core Accounting & TallyPrime Lab',
          detail: isHinglish
            ? 'Ledgers, Vouchers, Inventory management, aur Bank Reconciliation practical sikhna.'
            : 'Master ledgers, voucher entries, inventory tracking, and bank reconciliation.',
        },
        {
          stage: 'Stage 2 · Taxation',
          title: isHinglish ? 'GST Returns, E-Invoicing & TDS Practice' : 'GST Compliance, E-Invoicing & TDS',
          detail: isHinglish
            ? 'GSTR-1/3B reconciliation, input tax credit, aur practical tax computation.'
            : 'Practice GSTR-1/3B return workflows, input tax credit matching, and TDS filings.',
        },
        {
          stage: 'Stage 3 · Target Roles',
          title: isHinglish ? 'Potential Workplace Roles' : 'Typical Workplace Roles (Non-Guaranteed)',
          detail: isHinglish
            ? 'Accounts Executive, Billing Operator, GST Assistant, ya Junior Accountant roles ke liye tayari.'
            : 'Prepares skills relevant for Accounts Executive, Billing Specialist, GST Assistant, and Office Accountant roles.',
        },
      ],
      comparisonItems,
      suggestedFollowUps: isHinglish
        ? [
            'TallyPrime Ultimate, CAE aur ADFA compare karke batayein',
            'Kya course fees installments (kisht) mein pay kar sakte hain?',
            'Nichibagh Varanasi mein optional classroom training kaise hoti hai?',
          ]
        : [
            'Compare TallyPrime Ultimate vs CAE vs ADFA',
            'Is installment facility available for paying course fees?',
            'Tell me about Optional Varanasi Classroom training at Nichibagh',
          ],
    };
  }

  // Domain 2: Excel, MIS, Office, Data, Analytics, Power BI
  if (
    /\b(excel|mis|power\s*bi|office|spreadsheet|data|dashboard|vlookup|xlookup|pivot|analyst|corporate|word|powerpoint)\b|एक्सेल/i.test(
      rawPrompt
    )
  ) {
    const matched = findCoursesMatchingKeywords(
      courses,
      [['excel'], ['office'], ['adca'], ['dca']],
      3
    );
    const recommended = matched.length ? matched : courses.slice(0, 2);
    const comparisonItems = buildCourseComparisonMatrix(
      recommended.slice(0, 2).map((c) => c.slug),
      courses
    );

    return {
      detectedLanguage: lang,
      intentId: 'EXCEL_ANALYTICS',
      domainKey: 'EXCEL_ANALYTICS',
      headline: isHinglish
        ? 'MS Excel, MIS Reporting & Office Productivity Track'
        : 'MS Excel, MIS Reporting & Office Productivity Track',
      answerText: isHinglish
        ? 'Office executives, graduates aur job seekers ke liye MS Office aur Advanced Excel (Pivot Tables, Lookups, Dashboards, Data Cleaning) sabse high-demand workplace skills hain:'
        : 'MS Office and Advanced Excel (Pivot Tables, dynamic lookups, dashboards, and reporting automation) are core skills across corporate operations and MIS reporting:',
      bulletPoints: [
        ...recommended.map(formatCourseFeeLine),
        isHinglish
          ? 'Workplace Focus: XLOOKUP/INDEX-MATCH, interactive Pivot Dashboards, data cleaning, aur automated weekly MIS sheets.'
          : 'Workplace Focus: Dynamic lookups, interactive Pivot dashboards, structured data cleaning, and weekly MIS reports.',
      ],
      recommendedCourses: recommended,
      careerPathway: [
        {
          stage: 'Stage 1 · Core Office',
          title: isHinglish ? 'Documentation & Spreadsheets' : 'Workplace Office Suite',
          detail: isHinglish
            ? 'Professional Word reports, PowerPoint decks, aur clean Excel sheets banana.'
            : 'Create structured business documents, presentations, and clean spreadsheet models.',
        },
        {
          stage: 'Stage 2 · Reporting',
          title: isHinglish ? 'Formulas, Pivot Tables & MIS Dashboards' : 'Formulas, Pivot Tables & MIS',
          detail: isHinglish
            ? 'XLOOKUP/INDEX-MATCH, conditional analytics, aur weekly MIS reporting templates.'
            : 'Build interactive Pivot dashboards, multi-sheet lookups, and KPI tracking sheets.',
        },
        {
          stage: 'Stage 3 · Target Roles',
          title: isHinglish ? 'Typical Career Applications' : 'Relevant Career Paths (Non-Guaranteed)',
          detail: isHinglish
            ? 'Back-Office Coordinator, MIS Executive, Data Operations Assistant, aur Admin Analyst roles.'
            : 'Supports preparation for MIS Executive, Operations Coordinator, and Business Reporting Assistant roles.',
        },
      ],
      comparisonItems,
      suggestedFollowUps: isHinglish
        ? [
            'Working professionals aur business owners ke liye kaunse courses best hain?',
            'Courses ka syllabus aur practical modules kya-kya cover karte hain?',
            'Admission process step-by-step batayein',
          ]
        : [
            'Which courses suit working professionals and business owners?',
            'What syllabus and practical modules are covered in your courses?',
            'What is the step-by-step admission process at Empower Educare?',
          ],
    };
  }

  // Domain 3: Government Jobs, CCC, ADCA, DCA, O-Level, Computer, Basic, 10th/12th
  if (
    /\b(ccc|govt|government|sarkari|adca|dca|o-?level|nielit|python|coding|computer|basic|boc|10th|12th|beginner|fresher|it)\b|कंप्यूटर|सरकारी/i.test(
      rawPrompt
    )
  ) {
    const matched = findCoursesMatchingKeywords(
      courses,
      [['ccc'], ['adca'], ['boc'], ['dca']],
      3
    );
    const recommended = matched.length ? matched : courses.slice(0, 2);
    const comparisonItems = buildCourseComparisonMatrix(
      recommended.slice(0, 2).map((c) => c.slug),
      courses
    );

    return {
      detectedLanguage: lang,
      intentId: 'COMPUTER_GOVT',
      domainKey: 'COMPUTER_GOVT',
      headline: isHinglish
        ? 'Computer Fundamentals, CCC & Diploma Pathway'
        : 'Computer Fundamentals, CCC & Diploma Pathway',
      answerText: isHinglish
        ? 'Agar aap 10th/12th student hain, first-time computer learner hain, ya government/office vacancies ke liye strong computer foundation banana chahte hain, to CCC, BOC aur ADCA/DCA best starting options hain:'
        : 'Whether you are a 10th/12th student, a first-time learner, or preparing computer proficiency for public/private office exams, CCC, BOC, and ADCA/DCA build strong digital fluency step by step:',
      bulletPoints: [
        ...recommended.map(formatCourseFeeLine),
        isHinglish
          ? 'Includes: OS basics, MS Office, Internet/Digital Safety, AI digital productivity, aur structured MCQ/practical test practice.'
          : 'Includes: Operating systems, Office suite, digital safety, AI-era productivity, and structured MCQ/practical exam readiness.',
      ],
      recommendedCourses: recommended,
      careerPathway: [
        {
          stage: 'Stage 1 · Digital Basics',
          title: isHinglish ? 'OS, Typing, Internet & Digital Safety' : 'Computer & Digital Fundamentals',
          detail: isHinglish
            ? 'File management, typing habits, email etiquette, aur online portals.'
            : 'Operating systems, office tools, internet workflows, and digital documentation.',
        },
        {
          stage: 'Stage 2 · Certification / Diploma',
          title: isHinglish ? 'CCC Exam Prep ya ADCA Practical' : 'CCC Readiness or Diploma Track',
          detail: isHinglish
            ? 'Mock MCQ practice tests aur practical lab projects complete karein.'
            : 'Combine structured syllabus reading with MCQ practice and hands-on lab work.',
        },
        {
          stage: 'Stage 3 · Specialization',
          title: isHinglish ? 'Agla Step Chunein' : 'Next Specialization Options',
          detail: isHinglish
            ? 'Basics ke baad TallyPrime Accounting ya Advanced Excel specialization add kar sakte hain.'
            : 'Progress into TallyPrime Accounting, Advanced Excel Analytics, or IT skill tracks.',
        },
      ],
      comparisonItems,
      suggestedFollowUps: isHinglish
        ? [
            'Certificate ki validity aur online QR verification kaise hoti hai?',
            'Kya free counseling session ya free practice test try kar sakte hain?',
            'Nichibagh Varanasi mein optional classroom training kaise hoti hai?',
          ]
        : [
            'Tell me about certification validity and QR online verification',
            'Can I book a free counseling session or try free practice tests first?',
            'Tell me about Optional Varanasi Classroom training at Nichibagh',
          ],
    };
  }

  // Domain 4: Communication, Spoken English, Personality, Digital Marketing, HR, Sales, Detox
  if (
    /\b(english|spoken|communication|personality|confidence|soft\s*skill|digital\s*marketing|hr\s*management|sales\s*management|detox|career|ai)\b|इंग्लिश|स्पोकन/i.test(
      rawPrompt
    )
  ) {
    const matched = findCoursesMatchingKeywords(
      courses,
      [['career', 'yatra'], ['spoken', 'english'], ['personality'], ['digital', 'marketing']],
      3
    );
    const recommended = matched.length ? matched : courses.slice(0, 2);
    const comparisonItems = buildCourseComparisonMatrix(
      recommended.slice(0, 2).map((c) => c.slug),
      courses
    );

    return {
      detectedLanguage: lang,
      intentId: 'COMMUNICATION_CAREER',
      domainKey: 'COMMUNICATION_CAREER',
      headline: isHinglish
        ? 'Career Clarity, Communication & Modern Business Skills'
        : 'Career Clarity, Communication & Modern Workplace Skills',
      answerText: isHinglish
        ? 'Technical skills ke saath clear Spoken English, personality confidence, aur modern digital/business skills aapko workplace par stand out karne mein madad karti hain:'
        : 'Pairing core technical training with Spoken English fluency, workplace confidence, and modern business skills strengthens your professional readiness:',
      bulletPoints: [
        ...recommended.map(formatCourseFeeLine),
        isHinglish
          ? 'Best Combo: Spoken English ya Career Yatra ko TallyPrime / Excel Expert ke saath combine karke well-rounded profile banayein.'
          : 'Smart Pairing: Combine Spoken English or Personality Development with TallyPrime or Excel Expert for balanced workplace readiness.',
      ],
      recommendedCourses: recommended,
      careerPathway: [
        {
          stage: 'Stage 1 · Self-Discovery',
          title: isHinglish ? 'Strengths aur Career Direction' : 'Interest & Goal Alignment',
          detail: isHinglish
            ? 'Apne background (Commerce, Arts, Science) ke hisab se realistic skill roadmap banayein.'
            : 'Map your educational background and strengths to realistic domain pathways.',
        },
        {
          stage: 'Stage 2 · Communication',
          title: isHinglish ? 'Workplace English & Presentation' : 'Spoken English & Workplace Confidence',
          detail: isHinglish
            ? 'Daily speaking practice, professional email writing, aur interview mock sessions.'
            : 'Build fluency through structured speaking drills, professional writing, and interview prep.',
        },
        {
          stage: 'Stage 3 · Skill Pairing',
          title: isHinglish ? 'Core Domain Skill Add Karein' : 'Pair with a Core Technical Track',
          detail: isHinglish
            ? 'Communication ke saath Excel ya TallyPrime combine karne se profile complete banti hai.'
            : 'Combine communication training with Accounting/TallyPrime or Excel/MIS for well-rounded readiness.',
        },
      ],
      comparisonItems,
      suggestedFollowUps: isHinglish
        ? [
            'Kya job readiness, resume aur interview support milta hai?',
            'Empower Educare ke courses ki online fee kitni hai?',
            'Admission process step-by-step batayein',
          ]
        : [
            'Do you provide job readiness, resume, and interview support?',
            'What are the verified online course fees across Empower Educare courses?',
            'What is the step-by-step admission process at Empower Educare?',
          ],
    };
  }

  // General fallback — warm counselor welcome with top verified diverse recommendations
  const generalRecommended = findCoursesMatchingKeywords(
    courses,
    [['tallyprime', 'ultimate'], ['excel'], ['ccc'], ['career', 'yatra']],
    3
  );
  const recommended = generalRecommended.length
    ? generalRecommended
    : courses.slice(0, 3);
  const comparisonItems = buildCourseComparisonMatrix(
    recommended.slice(0, 2).map((c) => c.slug),
    courses
  );

  return {
    detectedLanguage: lang,
    intentId: 'GENERAL',
    domainKey: 'GENERAL',
    headline: isHinglish
      ? 'Namaste! Main hoon aapka Empower AI Career Counselor'
      : 'Welcome to Empower AI Career Counselor (Since 2003)',
    answerText: isHinglish
      ? 'Main English, Hindi ya Hinglish mein aapki education aur career goal ke hisab se Empower Educare ke 20 verified courses, fees, installments, syllabus aur Varanasi classroom details batane mein madad kar sakta hoon:'
      : 'I can help you explore Empower Educare’s 20 verified courses, online fees, installments, syllabus, Varanasi classroom batches, and admission steps in English or Hinglish:',
    bulletPoints: [
      isHinglish
        ? 'Upar diye gaye quick-question pills par tap karein ya apna sawal seedha type karein.'
        : 'Tap any quick-question pill above or type your question in English, Hindi, or Hinglish.',
      isHinglish
        ? '30 seconds mein personalized course match chahiye? "3-Step Finder" tab try karein.'
        : 'Want an instant match? Try our guided 3-Step Course Finder (Goal → Qualification → Mode).',
      isHinglish
        ? 'Human academic counselor se baat karne ke liye "Human Help" (WhatsApp) ya Callback form use karein.'
        : 'Need a human counselor? Use Human Help (WhatsApp) or request a consent-based callback anytime.',
    ],
    recommendedCourses: recommended,
    careerPathway: [
      {
        stage: 'Step 1',
        title: isHinglish ? 'Apna Background Batayein' : 'Share Your Background',
        detail: isHinglish
          ? '10th/12th, College student, Graduate, ya Working professional.'
          : '10th/12th learner, college student, graduate, or working professional.',
      },
      {
        stage: 'Step 2',
        title: isHinglish ? 'Domain aur Courses Compare Karein' : 'Compare Verified Programs',
        detail: isHinglish
          ? 'Accounting/GST, Excel/Office, Computer/CCC, ya Communication tracks compare karein.'
          : 'Compare Accounting/GST, Excel/Office, Computer/CCC, and Communication pathways side by side.',
      },
      {
        stage: 'Step 3',
        title: isHinglish ? 'Academic Counselor se Baat Karein' : 'Connect with an Academic Counselor',
        detail: isHinglish
          ? 'Consent ke saath apna mobile number share karein taaki Varanasi counselor aapko guide kar sakein.'
          : 'Opt in for a free callback to finalize batch timings, online access, and fee schedule.',
      },
    ],
    comparisonItems,
    suggestedFollowUps: isHinglish
      ? [
          'B.Com ke baad TallyPrime aur GST ke liye kaunsa course best hai?',
          'Empower Educare ke courses ki online fee kitni hai?',
          'Kya course fees installments (kisht) mein pay kar sakte hain?',
        ]
      : [
          'Which TallyPrime & GST course is best after B.Com?',
          'What are the verified online course fees across Empower Educare courses?',
          'Is installment facility available for paying course fees?',
        ],
  };
}

// ===========================================================================
// STUDENT PORTAL LMS — AI LEARNING & PRACTICE ASSISTANCE ENGINE
// ===========================================================================

export type StudentAiAssistMode =
  | 'EXPLAIN'
  | 'REVISION'
  | 'PRACTICE_QUIZ'
  | 'GAPS'
  | 'CHAT';

export interface StudentPracticeQuestionDraft {
  readonly id: string;
  readonly question: string;
  readonly options: readonly string[];
  readonly correctIndex: number;
  readonly explanation: string;
}

export interface StudentLearningAssistReply {
  readonly mode: StudentAiAssistMode;
  readonly language: AiLanguagePreference;
  readonly heading: string;
  readonly summary: string;
  readonly bulletPoints: readonly string[];
  readonly practiceQuestions: readonly StudentPracticeQuestionDraft[];
  readonly learningGaps: readonly string[];
  readonly integrityReminder: string;
}

function extractKeyHeadingsFromNotes(notes: string | null | undefined): string[] {
  if (!notes) return [];
  return notes
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('#') || line.startsWith('- ') || line.startsWith('* '))
    .map((line) => line.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '').trim())
    .filter((line) => line.length >= 6 && line.length <= 130)
    .slice(0, 5);
}

function buildDomainPracticeQuestions(
  courseTitle: string,
  topicTitle: string
): readonly StudentPracticeQuestionDraft[] {
  const hay = `${courseTitle} ${topicTitle}`.toLowerCase();

  if (/\b(tally|gst|account|tax|voucher|ledger|tds|adfa|cae)\b/.test(hay)) {
    return [
      {
        id: 'pq-acc-1',
        question:
          'In TallyPrime, which voucher type is typically used to record a credit sale of goods with GST?',
        options: [
          'Receipt Voucher (F6)',
          'Sales Voucher (F8)',
          'Contra Voucher (F4)',
          'Journal Voucher (F7)',
        ],
        correctIndex: 1,
        explanation:
          'Sales Voucher (F8) records both cash and credit sales along with applicable GST ledger calculations.',
      },
      {
        id: 'pq-acc-2',
        question:
          'When supplying goods within the same state (intra-state) under GST, which tax components generally apply?',
        options: [
          'Only IGST',
          'CGST and SGST',
          'TDS and TCS only',
          'Customs Duty only',
        ],
        correctIndex: 1,
        explanation:
          'Intra-state taxable supplies split the GST rate equally between Central GST (CGST) and State GST (SGST).',
      },
      {
        id: 'pq-acc-3',
        question:
          'Why is periodic Bank Reconciliation important in practical accounting?',
        options: [
          'To replace the Trial Balance',
          'To identify timing differences or entry omissions between Cash Book and Bank Statement',
          'To delete old customer invoices',
          'To skip GST return filing',
        ],
        correctIndex: 1,
        explanation:
          'Bank Reconciliation ensures the organization’s books match the actual bank statement by surfacing uncleared cheques, bank charges, or missed entries.',
      },
    ];
  }

  if (/\b(excel|mis|spreadsheet|pivot|formula|office|power\s*bi)\b/.test(hay)) {
    return [
      {
        id: 'pq-exl-1',
        question:
          'Which Excel feature lets you summarize thousands of rows by category, month, and totals without writing manual SUMIFS formulas?',
        options: ['Goal Seek', 'PivotTable', 'Freeze Panes', 'Text to Columns'],
        correctIndex: 1,
        explanation:
          'PivotTables dynamically group, filter, and aggregate large tabular datasets for fast MIS reporting.',
      },
      {
        id: 'pq-exl-2',
        question:
          'What is the main advantage of XLOOKUP over classic VLOOKUP?',
        options: [
          'XLOOKUP can search both left and right and defaults to an exact match',
          'XLOOKUP only works on numeric columns',
          'XLOOKUP disables cell formatting',
          'XLOOKUP removes duplicate rows automatically',
        ],
        correctIndex: 0,
        explanation:
          'XLOOKUP supports flexible lookup/return arrays in any direction and defaults to exact match, reducing broken column-index errors.',
      },
      {
        id: 'pq-exl-3',
        question:
          'Why should raw source data in an Excel workbook be converted into a formatted Excel Table (Ctrl + T)?',
        options: [
          'It automatically expands ranges when new rows are added to PivotTables and formulas',
          'It converts all numbers into text strings',
          'It hides formula errors permanently',
          'It disables sorting and filtering',
        ],
        correctIndex: 0,
        explanation:
          'Structured Excel Tables dynamically auto-expand, keeping linked PivotTables, charts, and formulas accurate as new records arrive.',
      },
    ];
  }

  return [
    {
      id: 'pq-gen-1',
      question: `When revising "${topicTitle || courseTitle}", which study habit best prepares you for practical lab & MCQ exams?`,
      options: [
        'Reading headings once without practicing steps',
        'Recreating practical steps hands-on and checking concept definitions aloud',
        'Skipping module assignments until the final exam',
        'Memorizing option letters from a sample test',
      ],
      correctIndex: 1,
      explanation:
        'Active recall combined with hands-on practical execution builds retention for both lab assignments and timed online MCQ tests.',
    },
    {
      id: 'pq-gen-2',
      question:
        'Before attempting an official module assessment in the Student Portal, what should you review first?',
      options: [
        'Unrelated social media posts',
        'Completed lesson notes, study materials (E-Books/PPTs/Audio), and pending assignment feedback',
        'Only the certificate template',
        'Only the fee receipt section',
      ],
      correctIndex: 1,
      explanation:
        'Reviewing lesson reading notes, NotebookLM topic audios, and faculty assignment feedback closes conceptual gaps before official exams.',
    },
    {
      id: 'pq-gen-3',
      question:
        'How should AI-generated practice drafts be used alongside official faculty assignments?',
      options: [
        'As self-study revision support while writing original assignment answers in your own words',
        'Copied verbatim as your final graded submission',
        'As a replacement for official faculty grading',
        'To unlock locked modules without completing prerequisites',
      ],
      correctIndex: 0,
      explanation:
        'AI practice tools help you check understanding and revise faster, while official learning progress and grading always remain with Empower Educare faculty.',
    },
  ];
}

export function generateStudentLearningReply(input: {
  readonly mode: StudentAiAssistMode;
  readonly prompt?: string;
  readonly language: AiLanguagePreference;
  readonly courseTitle: string;
  readonly activeModuleTitle?: string | null;
  readonly activeLessonTitle?: string | null;
  readonly activeLessonNotes?: string | null;
  readonly progressPct: number;
  readonly completedLessons: number;
  readonly totalLessons: number;
  readonly pendingAssignmentTitles: readonly string[];
  readonly lockedModuleTitles: readonly string[];
  readonly incompleteLessonTitles: readonly string[];
}): StudentLearningAssistReply {
  const isHinglish =
    input.language === 'hinglish' ||
    (input.prompt ? detectHinglishInput(input.prompt) : false);
  const lang: AiLanguagePreference = isHinglish ? 'hinglish' : 'en';
  const topic =
    input.activeLessonTitle || input.activeModuleTitle || input.courseTitle;
  const extractedPoints = extractKeyHeadingsFromNotes(input.activeLessonNotes);

  // Build real course-specific gap pointers from live LMS state
  const liveGaps: string[] = [];
  if (input.incompleteLessonTitles.length > 0) {
    liveGaps.push(
      isHinglish
        ? `${input.incompleteLessonTitles.length} lesson(s) abhi complete hone baaki hain — sabse pehle "${input.incompleteLessonTitles[0]}" finish karein.`
        : `${input.incompleteLessonTitles.length} lesson(s) remain incomplete — start by finishing "${input.incompleteLessonTitles[0]}".`
    );
  }
  if (input.pendingAssignmentTitles.length > 0) {
    liveGaps.push(
      isHinglish
        ? `Pending / Resubmit assignment: "${input.pendingAssignmentTitles[0]}" ko apne shabdon mein submit karein taaki faculty feedback mil sake.`
        : `Pending or revision assignment detected: submit "${input.pendingAssignmentTitles[0]}" in your own work for official faculty grading.`
    );
  }
  if (input.lockedModuleTitles.length > 0) {
    liveGaps.push(
      isHinglish
        ? `Agla module "${input.lockedModuleTitles[0]}" unlock karne ke liye current module ke lessons, assignment, aur module exam pass karna zaroori hai.`
        : `To unlock "${input.lockedModuleTitles[0]}", complete the current module’s lessons, submit its assignment, and pass the module assessment.`
    );
  }
  if (liveGaps.length === 0) {
    liveGaps.push(
      isHinglish
        ? 'Aapke saare current lessons aur assignments track par hain! Official Online Exam tab mein jakar apni taiyari check karein.'
        : 'All published lessons and assignments in this course are on track. Review your notes and head to Online Exams when ready.'
    );
  }

  if (input.mode === 'PRACTICE_QUIZ') {
    const questions = buildDomainPracticeQuestions(input.courseTitle, topic);
    return {
      mode: 'PRACTICE_QUIZ',
      language: lang,
      heading: isHinglish
        ? `Self-Practice Quiz Draft — ${topic}`
        : `Self-Practice Quiz Draft — ${topic}`,
      summary: isHinglish
        ? 'Ye 3 practice MCQs aapke self-check aur revision ke liye hain. Inka score aapke official LMS exam grade ya certificate par koi asar nahi dalta.'
        : 'Use these 3 practice MCQs to test your recall before official assessments. Practice scores are strictly for self-study and do not affect official grades or certificates.',
      bulletPoints: [],
      practiceQuestions: questions,
      learningGaps: liveGaps.slice(0, 2),
      integrityReminder: AI_LEARNING_INTEGRITY_NOTICE,
    };
  }

  if (input.mode === 'GAPS') {
    return {
      mode: 'GAPS',
      language: lang,
      heading: isHinglish
        ? `Learning Gap Pointers — ${input.courseTitle}`
        : `Learning Gap Pointers — ${input.courseTitle}`,
      summary: isHinglish
        ? `Aapka current course progress ${input.progressPct}% hai (${input.completedLessons}/${input.totalLessons} lessons completed). Aapke live LMS record ke basis par niche prioritized next steps diye gaye hain:`
        : `Your live progress in ${input.courseTitle} is ${input.progressPct}% (${input.completedLessons}/${input.totalLessons} lessons completed). Based on your current LMS progress, focus on these prioritized gaps:`,
      bulletPoints:
        extractedPoints.length > 0
          ? extractedPoints.map((pt) =>
              isHinglish ? `Active lesson revision point: ${pt}` : `Key concept to revisit: ${pt}`
            )
          : [
              isHinglish
                ? 'Active module ke View-Only E-Books, PPTs aur NotebookLM Topic Audios revise karein.'
                : 'Review the View-Only E-Books, Lecture Slides (PPT), and Topic Audio resources in this module.',
            ],
      practiceQuestions: [],
      learningGaps: liveGaps,
      integrityReminder: AI_LEARNING_INTEGRITY_NOTICE,
    };
  }

  if (input.mode === 'REVISION') {
    return {
      mode: 'REVISION',
      language: lang,
      heading: isHinglish
        ? `Structured Revision Plan — ${topic}`
        : `Structured Revision Guide — ${topic}`,
      summary: isHinglish
        ? `"${topic}" ko effectively revise karne ke liye 3-step active study routine follow karein:`
        : `Follow this focused 3-step revision cycle for "${topic}" in ${input.courseTitle}:`,
      bulletPoints: [
        isHinglish
          ? 'Step 1 (10 min): Lesson ke reading notes aur key definitions ko apni notebook mein 5 bullet points mein likhein.'
          : 'Step 1 (10 min): Summarize the lesson reading guide into 5 bullet points in your own words.',
        isHinglish
          ? 'Step 2 (15 min): View-Only Materials tab se PPT slides ya NotebookLM Topic Audio sun kar concepts reinforce karein.'
          : 'Step 2 (15 min): Reinforce concepts using the module’s PPT slides, PDF notes, or NotebookLM Topic Audio.',
        isHinglish
          ? 'Step 3 (15 min): Ek practical exercise khud perform karein aur phir 3-question Practice Quiz Draft attempt karein.'
          : 'Step 3 (15 min): Execute one practical workflow hands-on, then test recall with a Practice Quiz Draft.',
        ...extractedPoints.slice(0, 2).map((pt) =>
          isHinglish ? `Must-revise topic: ${pt}` : `Focus concept from current lesson: ${pt}`
        ),
      ],
      practiceQuestions: [],
      learningGaps: liveGaps.slice(0, 2),
      integrityReminder: AI_LEARNING_INTEGRITY_NOTICE,
    };
  }

  // EXPLAIN or CHAT mode
  const userQuestion = (input.prompt ?? '').trim();
  const focusPoints =
    extractedPoints.length > 0
      ? extractedPoints
      : [
          isHinglish
            ? `Core Concept: "${topic}" ke basic rules aur step-by-step workflow samjhein.`
            : `Core Concept: Break down the foundational rules and workflow of "${topic}".`,
          isHinglish
            ? 'Practical Application: Har theory point ko real office/accounting/lab example se jodein.'
            : 'Practical Application: Connect each rule to a real workplace or lab scenario.',
          isHinglish
            ? 'Common Mistake Check: Shortcuts ya ledger/formula inputs verify karne ki aadat dalein.'
            : 'Common Mistake Check: Double-check syntax, ledger groups, or formula references before finalizing output.',
        ];

  return {
    mode: input.mode,
    language: lang,
    heading:
      userQuestion.length > 0
        ? isHinglish
          ? `Concept Explanation: "${userQuestion.slice(0, 70)}"`
          : `Concept Explanation: "${userQuestion.slice(0, 70)}"`
        : isHinglish
          ? `Concept Breakdown — ${topic}`
          : `Concept Breakdown — ${topic}`,
    summary: isHinglish
      ? `${input.courseTitle} (${input.activeModuleTitle ?? 'Current Module'}) ke context mein "${userQuestion || topic}" ka simplified explanation niche diya gaya hai. Agar koi doubt bache to apne Empower Educare faculty se live class/lab mein zaroor puchein.`
      : `Here is a structured self-study explanation for "${userQuestion || topic}" within ${input.courseTitle} (${input.activeModuleTitle ?? 'Active Module'}). Always confirm practical edge cases with your Empower Educare faculty during lab review.`,
    bulletPoints: focusPoints,
    practiceQuestions: [],
    learningGaps: liveGaps.slice(0, 2),
    integrityReminder: AI_LEARNING_INTEGRITY_NOTICE,
  };
}

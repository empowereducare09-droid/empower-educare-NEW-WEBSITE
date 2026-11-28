import { listPublicCourses } from '../../services/courseService';
import {
  evaluateCourseModuleProgressionClient,
  type ClientProgressionAssignmentInput,
  type ClientProgressionModuleInput,
  type ClientProgressionSubmissionInput,
} from '../../utils/moduleProgression';
import {
  patchDevPreviewBundle,
  readDevPreviewBundle,
} from './devPreviewPersistence';
import type {
  AdminExamResultDto,
  AssessmentDto,
  AssessmentType,
  BulkGenerateWorkshopCertificatesPayload,
  BulkGenerateWorkshopCertificatesResultDto,
  BulkImportQuestionErrorDto,
  BulkImportQuestionRowPayload,
  BulkImportQuestionsResultDto,
  CertificateDetailDto,
  CertificateEligibilityCandidateDto,
  CertificateGrade,
  CertificateStatus,
  CreateAssessmentPayload,
  CreateExamQuestionPayload,
  ExamDifficulty,
  ExamQuestionDto,
  GradedQuestionBreakdownItem,
  IssueCertificatePayload,
  MarksheetStageScoreDto,
  PublicCertificateVerificationResult,
  StartedStudentExamAttemptDto,
  StudentExamListItemDto,
  SubmittedStudentExamResultDto,
  UpdateAssessmentPayload,
  UpdateExamQuestionPayload,
  WorkshopCertificateDto,
} from '../types';

/**
 * EMPOWER EDUCARE — PHASE 7.0 DEVELOPMENT PREVIEW EXAMS & CERTIFICATES STORE
 *
 * Mirrors all server-side Phase 7 invariants in non-production Dev Preview Mode:
 * - Minimum 33% pass threshold per mandatory stage and overall aggregate
 * - Server-side auto-grading (never exposes `correctOptionIndex` on start)
 * - Max attempts & duration enforcement
 * - Unpaid fee clearance enforcement (unless OWNER override with explicit reason)
 * - Zero-PII public `/verify` projection
 */

const MIN_PASS_PCT = 33;

function makeUuid(n: number): string {
  const hex = n.toString(16).padStart(12, '0');
  return `00000000-0000-4000-8000-${hex}`;
}

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3_600_000).toISOString();
}

function computeGrade(pct: number): CertificateGrade {
  if (pct >= 85) return 'A';
  if (pct >= 70) return 'B';
  if (pct >= 55) return 'C';
  if (pct >= 40) return 'D';
  return 'E';
}

function roundPct(obtained: number, max: number): number {
  if (max <= 0) return 0;
  return Math.round((obtained / max) * 10000) / 100;
}

interface StoredAttempt {
  readonly id: string;
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly assessmentId: string;
  readonly attemptNumber: number;
  readonly questionIds: readonly string[];
  answers: Record<string, number>;
  scoreObtained: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  readonly startedAt: string;
  submittedAt: string | null;
}

interface PreviewEnrollmentRef {
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly enrollmentId: string;
  readonly enrollmentCode: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly balanceDueInr: number;
}

interface LmsProgressionBridge {
  getCourseLmsInputs(
    courseId: string,
    studentId: string
  ): {
    readonly modules: readonly ClientProgressionModuleInput[];
    readonly assignments: readonly ClientProgressionAssignmentInput[];
    readonly submissions: readonly ClientProgressionSubmissionInput[];
  };
  onModuleExamScored?(input: {
    readonly studentId: string;
    readonly courseId: string;
    readonly moduleNumber: number;
    readonly scoreObtained: number;
    readonly maxScore: number;
    readonly passed: boolean;
  }): void;
}

class DevPreviewExamsStore {
  private questions: ExamQuestionDto[] = [];
  private assessments: AssessmentDto[] = [];
  private attempts: StoredAttempt[] = [];
  private certificates: CertificateDetailDto[] = [];
  private workshopCertificates: WorkshopCertificateDto[] = [];
  private enrollments: PreviewEnrollmentRef[] = [];
  private idSeq = 7000;
  private certSeq = 2;
  private workshopCertSeq = 2;
  private lmsBridge: LmsProgressionBridge | null = null;

  constructor() {
    this.seed();
    this.hydrateFromPersistence();
  }

  registerLmsProgressionBridge(bridge: LmsProgressionBridge): void {
    this.lmsBridge = bridge;
  }

  private resolveExamStudentId(studentId: string): string {
    if (this.enrollments.some((e) => e.studentId === studentId)) {
      return studentId;
    }
    const decMatch = /^10000000-0000-4000-8000-(\d{12})$/.exec(studentId);
    if (decMatch) {
      const seq = Number.parseInt(decMatch[1]!, 10);
      if (Number.isFinite(seq)) {
        const hexId = makeUuid(seq);
        if (this.enrollments.some((e) => e.studentId === hexId)) {
          return hexId;
        }
      }
    }
    return studentId;
  }

  getCourseAssessmentsAndAttemptsForStudent(
    courseId: string,
    studentId: string
  ): {
    readonly assessments: readonly {
      readonly id: string;
      readonly assessmentType: AssessmentType;
      readonly moduleNumber: number | null;
      readonly isPublished: boolean;
    }[];
    readonly attempts: readonly {
      readonly assessmentId: string;
      readonly passed: boolean;
      readonly submittedAt: string | null;
    }[];
  } {
    const resolvedStudentId = this.resolveExamStudentId(studentId);
    const courseAssessments = this.assessments
      .filter((a) => a.courseId === courseId && a.isPublished)
      .map((a) => ({
        id: a.id,
        assessmentType: a.assessmentType,
        moduleNumber: a.moduleNumber,
        isPublished: a.isPublished,
      }));
    const assessmentIds = new Set(courseAssessments.map((a) => a.id));
    const studentAttempts = this.attempts
      .filter(
        (att) =>
          att.studentId === resolvedStudentId &&
          assessmentIds.has(att.assessmentId)
      )
      .map((att) => ({
        assessmentId: att.assessmentId,
        passed: att.passed,
        submittedAt: att.submittedAt,
      }));
    return { assessments: courseAssessments, attempts: studentAttempts };
  }

  private evaluateProgressionForStudentCourse(
    courseId: string,
    studentId: string
  ) {
    const lmsInputs = this.lmsBridge
      ? this.lmsBridge.getCourseLmsInputs(courseId, studentId)
      : { modules: [], assignments: [], submissions: [] };
    const examInputs = this.getCourseAssessmentsAndAttemptsForStudent(
      courseId,
      studentId
    );
    return evaluateCourseModuleProgressionClient({
      modules: lmsInputs.modules,
      assignments: lmsInputs.assignments,
      submissions: lmsInputs.submissions,
      assessments: examInputs.assessments,
      attempts: examInputs.attempts,
    });
  }

  private persistState(): void {
    patchDevPreviewBundle('examsStore', {
      questions: this.questions,
      assessments: this.assessments,
      attempts: this.attempts,
      certificates: this.certificates,
      workshopCertificates: this.workshopCertificates,
      enrollments: this.enrollments,
      idSeq: this.idSeq,
      certSeq: this.certSeq,
      workshopCertSeq: this.workshopCertSeq,
    });
  }

  private hydrateFromPersistence(): void {
    const bundle = readDevPreviewBundle();
    const saved = bundle?.examsStore as
      | {
          questions?: ExamQuestionDto[];
          assessments?: AssessmentDto[];
          attempts?: StoredAttempt[];
          certificates?: CertificateDetailDto[];
          workshopCertificates?: WorkshopCertificateDto[];
          enrollments?: PreviewEnrollmentRef[];
          idSeq?: number;
          certSeq?: number;
          workshopCertSeq?: number;
        }
      | undefined;
    if (!saved || typeof saved !== 'object') return;
    if (Array.isArray(saved.questions)) this.questions = saved.questions;
    if (Array.isArray(saved.assessments)) this.assessments = saved.assessments;
    if (Array.isArray(saved.attempts)) this.attempts = saved.attempts;
    if (Array.isArray(saved.certificates)) this.certificates = saved.certificates;
    if (Array.isArray(saved.workshopCertificates)) {
      this.workshopCertificates = saved.workshopCertificates;
    }
    if (Array.isArray(saved.enrollments)) this.enrollments = saved.enrollments;
    if (typeof saved.idSeq === 'number') this.idSeq = saved.idSeq;
    if (typeof saved.certSeq === 'number') this.certSeq = saved.certSeq;
    if (typeof saved.workshopCertSeq === 'number') {
      this.workshopCertSeq = saved.workshopCertSeq;
    }
  }

  persistNow(): void {
    this.persistState();
  }

  reloadFromStorage(): void {
    this.questions = [];
    this.assessments = [];
    this.attempts = [];
    this.certificates = [];
    this.workshopCertificates = [];
    this.enrollments = [];
    this.idSeq = 7000;
    this.certSeq = 2;
    this.workshopCertSeq = 2;
    this.seed();
    this.hydrateFromPersistence();
  }

  reset(): void {
    this.questions = [];
    this.assessments = [];
    this.attempts = [];
    this.certificates = [];
    this.workshopCertificates = [];
    this.enrollments = [];
    this.idSeq = 7000;
    this.certSeq = 2;
    this.workshopCertSeq = 2;
    this.seed();
  }

  private nextUuid(): string {
    this.idSeq += 1;
    return makeUuid(this.idSeq);
  }

  private resolveCourse(slug: string): { id: string; title: string } {
    const all = listPublicCourses();
    const match =
      all.find(
        (c) =>
          c.slug === slug ||
          c.id === slug ||
          (slug === 'cae' &&
            (c.id === 'crs-cae' ||
              c.slug === 'cae-certified-accounting-executive')) ||
          (slug === 'tallyprime-ultimate' && c.id === 'crs-tally-ultimate') ||
          (slug === 'ai-powered-adfa' && c.id === 'crs-adfa')
      ) ?? all[0];
    return {
      id: match?.id ?? makeUuid(101),
      title: match?.name ?? slug.toUpperCase(),
    };
  }

  private seed(): void {
    const cae = this.resolveCourse('cae');
    const tally = this.resolveCourse('tallyprime-ultimate');
    const adfa = this.resolveCourse('ai-powered-adfa');

    // Sync with devPreviewData seeded students & enrollments
    this.enrollments = [
      {
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        enrollmentId: makeUuid(451),
        enrollmentCode: 'EE-ENR-2026-0106',
        courseId: cae.id,
        courseTitle: cae.title,
        balanceDueInr: 4000, // Partial installment due -> demonstrates fee clearance block / OWNER override
      },
      {
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        enrollmentId: makeUuid(455),
        enrollmentCode: 'EE-ENR-2026-0110',
        courseId: tally.id,
        courseTitle: tally.title,
        balanceDueInr: 0,
      },
      {
        studentId: makeUuid(402),
        studentCode: 'EE-STU-2026-0202',
        studentName: 'Neha Agarwal',
        enrollmentId: makeUuid(452),
        enrollmentCode: 'EE-ENR-2026-0107',
        courseId: tally.id,
        courseTitle: tally.title,
        balanceDueInr: 0,
      },
      {
        studentId: makeUuid(403),
        studentCode: 'EE-STU-2026-0203',
        studentName: 'Deepak Kumar',
        enrollmentId: makeUuid(453),
        enrollmentCode: 'EE-ENR-2026-0108',
        courseId: adfa.id,
        courseTitle: adfa.title,
        balanceDueInr: 0,
      },
    ];

    const qCae1 = makeUuid(7101);
    const qCae2 = makeUuid(7102);
    const qCae3 = makeUuid(7103);
    const qCae4 = makeUuid(7104);
    const qCae5 = makeUuid(7105);
    const qTally1 = makeUuid(7111);
    const qTally2 = makeUuid(7112);
    const qTally3 = makeUuid(7113);
    const qTally4 = makeUuid(7114);
    const qTally5 = makeUuid(7115);

    this.questions = [
      {
        id: qCae1,
        courseId: cae.id,
        courseTitle: cae.title,
        moduleNumber: 1,
        questionText:
          'Under the Golden Rules of Accounting, which rule applies to Nominal Accounts?',
        options: [
          'Debit what comes in, Credit what goes out',
          'Debit the receiver, Credit the giver',
          'Debit all expenses & losses, Credit all incomes & gains',
          'Debit assets, Credit liabilities only',
        ],
        correctOptionIndex: 2,
        marks: 2,
        explanation:
          'Nominal accounts track expenses, losses, incomes, and gains: debit all expenses & losses, credit all incomes & gains.',
        difficulty: 'EASY',
        isActive: true,
        createdAt: hoursAgo(96),
        updatedAt: hoursAgo(96),
      },
      {
        id: qCae2,
        courseId: cae.id,
        courseTitle: cae.title,
        moduleNumber: 1,
        questionText:
          'Which voucher type is used in accounting when cash is deposited directly into the business bank account?',
        options: [
          'Payment Voucher (F5)',
          'Contra Voucher (F4)',
          'Receipt Voucher (F6)',
          'Journal Voucher (F7)',
        ],
        correctOptionIndex: 1,
        marks: 2,
        explanation:
          'Contra Voucher (F4) records cash-to-bank, bank-to-cash, and inter-bank fund transfers.',
        difficulty: 'EASY',
        isActive: true,
        createdAt: hoursAgo(95),
        updatedAt: hoursAgo(95),
      },
      {
        id: qCae3,
        courseId: cae.id,
        courseTitle: cae.title,
        moduleNumber: 2,
        questionText:
          'In Indian GST compliance, an intra-state taxable supply of goods within Uttar Pradesh attracts which taxes?',
        options: [
          'IGST only',
          'CGST + SGST in equal halves',
          'UGST only',
          'Exempt from GST automatically',
        ],
        correctOptionIndex: 1,
        marks: 2,
        explanation:
          'Intra-state supplies split the applicable GST rate equally between Central GST (CGST) and State GST (SGST).',
        difficulty: 'MEDIUM',
        isActive: true,
        createdAt: hoursAgo(94),
        updatedAt: hoursAgo(94),
      },
      {
        id: qCae4,
        courseId: cae.id,
        courseTitle: cae.title,
        moduleNumber: 2,
        questionText:
          'Which Excel function searches a lookup value vertically in the leftmost column and returns a corresponding value from a specified column?',
        options: ['SUMIF', 'VLOOKUP', 'COUNTBLANK', 'CONCAT'],
        correctOptionIndex: 1,
        marks: 2,
        explanation:
          'VLOOKUP (and modern XLOOKUP) retrieves matching values from structured tables by key.',
        difficulty: 'EASY',
        isActive: true,
        createdAt: hoursAgo(93),
        updatedAt: hoursAgo(93),
      },
      {
        id: qCae5,
        courseId: cae.id,
        courseTitle: cae.title,
        moduleNumber: 3,
        questionText:
          'Which GST return summarizes outward taxable supplies invoice-wise filed by a regular taxpayer?',
        options: ['GSTR-1', 'GSTR-2B', 'GSTR-9C', 'Form 26AS'],
        correctOptionIndex: 0,
        marks: 2,
        explanation:
          'GSTR-1 captures outward sales supplies, while GSTR-3B is the monthly summary return for tax payment.',
        difficulty: 'MEDIUM',
        isActive: true,
        createdAt: hoursAgo(92),
        updatedAt: hoursAgo(92),
      },
      {
        id: qTally1,
        courseId: tally.id,
        courseTitle: tally.title,
        moduleNumber: 1,
        questionText:
          'In TallyPrime, which shortcut key opens the Company Features screen (F11) to enable GST and TDS?',
        options: ['F11', 'F12', 'Alt + F2', 'Ctrl + Q'],
        correctOptionIndex: 0,
        marks: 2,
        explanation:
          'F11 opens Company Features where Accounting, Inventory, GST, TDS, and Payroll features are enabled.',
        difficulty: 'EASY',
        isActive: true,
        createdAt: hoursAgo(90),
        updatedAt: hoursAgo(90),
      },
      {
        id: qTally2,
        courseId: tally.id,
        courseTitle: tally.title,
        moduleNumber: 1,
        questionText:
          'Under which default group should "Input CGST" and "Output IGST" ledgers be created in TallyPrime?',
        options: [
          'Indirect Expenses',
          'Duties & Taxes',
          'Current Liabilities (Unsecured)',
          'Direct Incomes',
        ],
        correctOptionIndex: 1,
        marks: 2,
        explanation:
          'All GST, TDS, and statutory tax ledgers belong under the Duties & Taxes primary group.',
        difficulty: 'EASY',
        isActive: true,
        createdAt: hoursAgo(89),
        updatedAt: hoursAgo(89),
      },
      {
        id: qTally3,
        courseId: tally.id,
        courseTitle: tally.title,
        moduleNumber: 2,
        questionText:
          'Which TallyPrime feature allows instant navigation to any report or voucher from anywhere without losing your current screen?',
        options: ['Go To (Alt + G)', 'Split Company', 'Backup Restore', 'Audit Trail'],
        correctOptionIndex: 0,
        marks: 2,
        explanation:
          'Alt + G (Go To) is TallyPrime’s signature multitasking search bar for reports and masters.',
        difficulty: 'MEDIUM',
        isActive: true,
        createdAt: hoursAgo(88),
        updatedAt: hoursAgo(88),
      },
      {
        id: qTally4,
        courseId: tally.id,
        courseTitle: tally.title,
        moduleNumber: 2,
        questionText:
          'When recording a Credit Note for sales return with GST adjustment in TallyPrime, what shortcut opens Credit Note?',
        options: ['Alt + F6', 'Alt + F5', 'F8', 'F9'],
        correctOptionIndex: 0,
        marks: 2,
        explanation:
          'Alt + F6 opens Credit Note (sales return) and Alt + F5 opens Debit Note (purchase return).',
        difficulty: 'MEDIUM',
        isActive: true,
        createdAt: hoursAgo(87),
        updatedAt: hoursAgo(87),
      },
      {
        id: qTally5,
        courseId: tally.id,
        courseTitle: tally.title,
        moduleNumber: 3,
        questionText:
          'What is the purpose of GSTR-2B reconciliation inside TallyPrime?',
        options: [
          'Matching purchase register ITC against supplier-filed portal statement',
          'Calculating employee provident fund',
          'Generating bank cheques automatically',
          'Creating depreciation schedules',
        ],
        correctOptionIndex: 0,
        marks: 2,
        explanation:
          'GSTR-2B reconciliation verifies eligible Input Tax Credit (ITC) against supplier-uploaded invoices on the GST portal.',
        difficulty: 'HARD',
        isActive: true,
        createdAt: hoursAgo(86),
        updatedAt: hoursAgo(86),
      },
    ];

    const aCaeMod1 = makeUuid(7201);
    const aCaeFinal = makeUuid(7202);
    const aTallyFinal = makeUuid(7203);

    this.assessments = [
      {
        id: aCaeMod1,
        courseId: cae.id,
        courseTitle: cae.title,
        title: 'CAE Module 1 MCQ — Financial Accounting & Golden Rules',
        assessmentType: 'MODULE_MCQ',
        moduleNumber: 1,
        durationMinutes: 15,
        passingPercentage: 33,
        maxAttempts: 3,
        questionCount: 2,
        availableQuestionCount: 2,
        isPublished: true,
        createdBy: makeUuid(1),
        createdAt: hoursAgo(80),
        updatedAt: hoursAgo(80),
      },
      {
        id: aCaeFinal,
        courseId: cae.id,
        courseTitle: cae.title,
        title: 'CAE Final Certification Examination (Accounting, GST & Excel)',
        assessmentType: 'FINAL_EXAM',
        moduleNumber: null,
        durationMinutes: 30,
        passingPercentage: 33,
        maxAttempts: 3,
        questionCount: 5,
        availableQuestionCount: 5,
        isPublished: true,
        createdBy: makeUuid(1),
        createdAt: hoursAgo(78),
        updatedAt: hoursAgo(78),
      },
      {
        id: aTallyFinal,
        courseId: tally.id,
        courseTitle: tally.title,
        title: 'TallyPrime Ultimate — Final GST & Voucher Certification Exam',
        assessmentType: 'FINAL_EXAM',
        moduleNumber: null,
        durationMinutes: 30,
        passingPercentage: 33,
        maxAttempts: 3,
        questionCount: 5,
        availableQuestionCount: 5,
        isPublished: true,
        createdBy: makeUuid(1),
        createdAt: hoursAgo(76),
        updatedAt: hoursAgo(76),
      },
    ];

    // Seed realistic submitted attempts
    this.attempts = [
      {
        id: makeUuid(7301),
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        enrollmentId: makeUuid(451),
        enrollmentCode: 'EE-ENR-2026-0106',
        assessmentId: aCaeMod1,
        attemptNumber: 1,
        questionIds: [qCae1, qCae2],
        answers: { [qCae1]: 2, [qCae2]: 1 },
        scoreObtained: 4,
        maxScore: 4,
        percentage: 100,
        passed: true,
        startedAt: hoursAgo(40),
        submittedAt: hoursAgo(39.8),
      },
      {
        id: makeUuid(7302),
        studentId: makeUuid(402),
        studentCode: 'EE-STU-2026-0202',
        studentName: 'Neha Agarwal',
        enrollmentId: makeUuid(452),
        enrollmentCode: 'EE-ENR-2026-0107',
        assessmentId: aTallyFinal,
        attemptNumber: 1,
        questionIds: [qTally1, qTally2, qTally3, qTally4, qTally5],
        answers: {
          [qTally1]: 0,
          [qTally2]: 1,
          [qTally3]: 0,
          [qTally4]: 0,
          [qTally5]: 0,
        },
        scoreObtained: 10,
        maxScore: 10,
        percentage: 100,
        passed: true,
        startedAt: hoursAgo(30),
        submittedAt: hoursAgo(29.6),
      },
      {
        id: makeUuid(7303),
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        enrollmentId: makeUuid(455),
        enrollmentCode: 'EE-ENR-2026-0110',
        assessmentId: aTallyFinal,
        attemptNumber: 1,
        questionIds: [qTally1, qTally2, qTally3, qTally4, qTally5],
        answers: {
          [qTally1]: 0,
          [qTally2]: 1,
          [qTally3]: 0,
          [qTally4]: 0,
          [qTally5]: 1,
        },
        scoreObtained: 8,
        maxScore: 10,
        percentage: 80,
        passed: true,
        startedAt: hoursAgo(24),
        submittedAt: hoursAgo(23.5),
      },
    ];

    // Seed verified certificates (publicly verifiable at /verify/EE-CERT-2026-00001 and EE-CERT-2026-00002)
    this.certificates = [
      {
        id: makeUuid(7401),
        certificateNumber: 'EE-CERT-2026-00001',
        studentId: makeUuid(402),
        studentCode: 'EE-STU-2026-0202',
        studentName: 'Neha Agarwal',
        enrollmentId: makeUuid(452),
        enrollmentCode: 'EE-ENR-2026-0107',
        courseId: tally.id,
        courseTitle: tally.title,
        grade: 'A',
        percentage: 100,
        resultLabel: 'PASS',
        issuedAt: hoursAgo(20),
        issuedBy: makeUuid(1),
        issuedByLabel: 'Ashish Verma (Preview Owner)',
        feeOverrideByOwner: false,
        feeOverrideReason: null,
        status: 'VALID',
        revocationReason: null,
        revokedAt: null,
        stageScores: [
          {
            assessmentId: aTallyFinal,
            title: 'TallyPrime Ultimate — Final GST & Voucher Certification Exam',
            assessmentType: 'FINAL_EXAM',
            scoreObtained: 10,
            maxScore: 10,
            percentage: 100,
            passingPercentage: 33,
            passed: true,
          },
        ],
      },
      {
        id: makeUuid(7402),
        certificateNumber: 'EE-CERT-2026-00002',
        studentId: makeUuid(401),
        studentCode: 'EE-STU-2026-0201',
        studentName: 'Saurabh Pandey',
        enrollmentId: makeUuid(455),
        enrollmentCode: 'EE-ENR-2026-0110',
        courseId: tally.id,
        courseTitle: tally.title,
        grade: 'B',
        percentage: 80,
        resultLabel: 'PASS',
        issuedAt: hoursAgo(12),
        issuedBy: makeUuid(1),
        issuedByLabel: 'Ashish Verma (Preview Owner)',
        feeOverrideByOwner: false,
        feeOverrideReason: null,
        status: 'VALID',
        revocationReason: null,
        revokedAt: null,
        stageScores: [
          {
            assessmentId: aTallyFinal,
            title: 'TallyPrime Ultimate — Final GST & Voucher Certification Exam',
            assessmentType: 'FINAL_EXAM',
            scoreObtained: 8,
            maxScore: 10,
            percentage: 80,
            passingPercentage: 33,
            passed: true,
          },
        ],
      },
    ];

    this.workshopCertificates = [
      {
        id: 'ws-cert-sms-001',
        certificateNumber: 'EE-WS-2026-00001',
        batchId: 'WS-BATCH-2026-SMS01',
        participantName: 'Ananya Srivastava',
        workshopTitle: 'AI-Powered Accounting, GST & TallyPrime Career Workshop',
        institutionName: 'SMS Varanasi (School of Management Sciences)',
        workshopDate: '2026-02-18',
        durationOrCredits: '6 Hours · 1 Credit',
        remarks: 'Active participation and practical lab completion',
        issuedAt: hoursAgo(96),
        issuedBy: makeUuid(1),
        issuedByLabel: 'Ashish Verma (Founder & Director)',
        status: 'VALID',
        revocationReason: null,
        revokedAt: null,
      },
      {
        id: 'ws-cert-sms-002',
        certificateNumber: 'EE-WS-2026-00002',
        batchId: 'WS-BATCH-2026-SMS01',
        participantName: 'Rohan Tiwari',
        workshopTitle: 'AI-Powered Accounting, GST & TallyPrime Career Workshop',
        institutionName: 'SMS Varanasi (School of Management Sciences)',
        workshopDate: '2026-02-18',
        durationOrCredits: '6 Hours · 1 Credit',
        remarks: 'Outstanding practical performance',
        issuedAt: hoursAgo(96),
        issuedBy: makeUuid(1),
        issuedByLabel: 'Ashish Verma (Founder & Director)',
        status: 'VALID',
        revocationReason: null,
        revokedAt: null,
      },
    ];
  }

  private getCourseTitle(courseId: string): string {
    const match = listPublicCourses().find((c) => c.id === courseId);
    return match?.name ?? 'Official Course';
  }

  private countAvailableQuestions(
    courseId: string,
    moduleNumber: number | null
  ): number {
    return this.questions.filter(
      (q) =>
        q.courseId === courseId &&
        q.isActive &&
        (moduleNumber === null || q.moduleNumber === moduleNumber)
    ).length;
  }

  // -------------------- ADMIN EXAMS --------------------

  listQuestions(filters: {
    courseId?: string;
    moduleNumber?: number;
    difficulty?: ExamDifficulty | '';
    search?: string;
  } = {}): { readonly questions: readonly ExamQuestionDto[]; readonly total: number } {
    const searchLower = filters.search?.trim().toLowerCase() ?? '';
    const filtered = this.questions.filter((q) => {
      if (filters.courseId && q.courseId !== filters.courseId) return false;
      if (
        filters.moduleNumber !== undefined &&
        q.moduleNumber !== filters.moduleNumber
      ) {
        return false;
      }
      if (filters.difficulty && q.difficulty !== filters.difficulty) return false;
      if (
        searchLower &&
        !q.questionText.toLowerCase().includes(searchLower) &&
        !q.courseTitle.toLowerCase().includes(searchLower)
      ) {
        return false;
      }
      return true;
    });
    return { questions: filtered, total: filtered.length };
  }

  createQuestion(payload: CreateExamQuestionPayload): {
    readonly question: ExamQuestionDto;
  } {
    const nowIso = new Date().toISOString();
    const created: ExamQuestionDto = {
      id: this.nextUuid(),
      courseId: payload.courseId,
      courseTitle: this.getCourseTitle(payload.courseId),
      moduleNumber: payload.moduleNumber,
      questionText: payload.questionText.trim(),
      options: [...payload.options],
      correctOptionIndex: payload.correctOptionIndex,
      marks: payload.marks,
      explanation: payload.explanation?.trim() || null,
      difficulty: payload.difficulty,
      isActive: payload.isActive ?? true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.questions = [created, ...this.questions];
    this.persistState();
    return { question: created };
  }

  updateQuestion(
    id: string,
    payload: UpdateExamQuestionPayload
  ): { readonly question: ExamQuestionDto } {
    const existing = this.questions.find((q) => q.id === id);
    if (!existing) throw new Error('Question not found.');
    const updated: ExamQuestionDto = {
      ...existing,
      moduleNumber: payload.moduleNumber ?? existing.moduleNumber,
      questionText: payload.questionText?.trim() ?? existing.questionText,
      options: payload.options ? [...payload.options] : existing.options,
      correctOptionIndex:
        payload.correctOptionIndex ?? existing.correctOptionIndex,
      marks: payload.marks ?? existing.marks,
      explanation:
        payload.explanation !== undefined
          ? payload.explanation?.trim() || null
          : existing.explanation,
      difficulty: payload.difficulty ?? existing.difficulty,
      isActive: payload.isActive ?? existing.isActive,
      updatedAt: new Date().toISOString(),
    };
    this.questions = this.questions.map((q) => (q.id === id ? updated : q));
    this.persistState();
    return { question: updated };
  }

  private resolveCourseByReference(row: BulkImportQuestionRowPayload): {
    id: string;
    name: string;
  } | null {
    const all = listPublicCourses();
    if (row.courseId) {
      const byId = all.find(
        (c) => c.id.toLowerCase() === row.courseId!.trim().toLowerCase()
      );
      if (byId) return { id: byId.id, name: byId.name };
    }
    if (row.courseCode) {
      const target = row.courseCode.trim().toLowerCase();
      const byCode = all.find(
        (c) =>
          c.id.toLowerCase() === target ||
          (c.code && c.code.toLowerCase() === target)
      );
      if (byCode) return { id: byCode.id, name: byCode.name };
    }
    if (row.slug) {
      const target = row.slug.trim().toLowerCase();
      const bySlug = all.find(
        (c) =>
          c.slug.toLowerCase() === target ||
          c.legacySlugs.some((ls) => ls.toLowerCase() === target) ||
          (c.code && c.code.toLowerCase() === target) ||
          c.id.toLowerCase() === target ||
          c.name.toLowerCase().includes(` ${target} `) ||
          c.name.toLowerCase().endsWith(` ${target}`)
      );
      if (bySlug) return { id: bySlug.id, name: bySlug.name };
    }
    return null;
  }

  bulkImportQuestions(payload: {
    readonly sourceFileType: 'xlsx' | 'xls' | 'csv' | 'manual';
    readonly rows: readonly BulkImportQuestionRowPayload[];
  }): BulkImportQuestionsResultDto {
    const created: ExamQuestionDto[] = [];
    const errors: BulkImportQuestionErrorDto[] = [];
    const nowIso = new Date().toISOString();

    payload.rows.forEach((row, index) => {
      const resolved = this.resolveCourseByReference(row);
      const courseRef =
        row.courseCode ?? row.slug ?? row.courseId ?? `row-${index + 1}`;
      if (!resolved) {
        errors.push({
          rowNumber: index + 2,
          message: `Course not found for reference "${courseRef}".`,
        });
        return;
      }
      const item: ExamQuestionDto = {
        id: this.nextUuid(),
        courseId: resolved.id,
        courseTitle: resolved.name,
        moduleNumber: row.moduleNumber ?? 1,
        questionText: row.questionText.trim(),
        options: [
          row.options[0].trim(),
          row.options[1].trim(),
          row.options[2].trim(),
          row.options[3].trim(),
        ],
        correctOptionIndex: row.correctOptionIndex,
        marks: row.marks ?? 2,
        explanation: row.explanation?.trim() || null,
        difficulty: row.difficulty ?? 'MEDIUM',
        isActive: row.isActive ?? true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      created.push(item);
    });

    if (created.length > 0) {
      this.questions = [...created.slice().reverse(), ...this.questions];
      this.persistState();
    }

    return {
      importedCount: created.length,
      skippedCount: errors.length,
      questions: created,
      errors,
    };
  }

  listAssessments(filters: {
    courseId?: string;
    assessmentType?: AssessmentType | '';
  } = {}): { readonly assessments: readonly AssessmentDto[]; readonly total: number } {
    const filtered = this.assessments
      .filter((a) => {
        if (filters.courseId && a.courseId !== filters.courseId) return false;
        if (filters.assessmentType && a.assessmentType !== filters.assessmentType) {
          return false;
        }
        return true;
      })
      .map((a) => ({
        ...a,
        availableQuestionCount: this.countAvailableQuestions(
          a.courseId,
          a.moduleNumber
        ),
      }));
    return { assessments: filtered, total: filtered.length };
  }

  createAssessment(payload: CreateAssessmentPayload): {
    readonly assessment: AssessmentDto;
  } {
    const nowIso = new Date().toISOString();
    const passingPercentage = Math.max(MIN_PASS_PCT, payload.passingPercentage);
    const created: AssessmentDto = {
      id: this.nextUuid(),
      courseId: payload.courseId,
      courseTitle: this.getCourseTitle(payload.courseId),
      title: payload.title.trim(),
      assessmentType: payload.assessmentType,
      moduleNumber: payload.moduleNumber ?? null,
      durationMinutes: payload.durationMinutes,
      passingPercentage,
      maxAttempts: payload.maxAttempts,
      questionCount: payload.questionCount,
      availableQuestionCount: this.countAvailableQuestions(
        payload.courseId,
        payload.moduleNumber ?? null
      ),
      isPublished: payload.isPublished ?? false,
      createdBy: makeUuid(1),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.assessments = [created, ...this.assessments];
    this.persistState();
    return { assessment: created };
  }

  updateAssessment(
    id: string,
    payload: UpdateAssessmentPayload
  ): { readonly assessment: AssessmentDto } {
    const existing = this.assessments.find((a) => a.id === id);
    if (!existing) throw new Error('Assessment not found.');
    const nextModuleNumber =
      payload.moduleNumber !== undefined
        ? payload.moduleNumber
        : existing.moduleNumber;
    const updated: AssessmentDto = {
      ...existing,
      title: payload.title?.trim() ?? existing.title,
      assessmentType: payload.assessmentType ?? existing.assessmentType,
      moduleNumber: nextModuleNumber,
      durationMinutes: payload.durationMinutes ?? existing.durationMinutes,
      passingPercentage:
        payload.passingPercentage !== undefined
          ? Math.max(MIN_PASS_PCT, payload.passingPercentage)
          : existing.passingPercentage,
      maxAttempts: payload.maxAttempts ?? existing.maxAttempts,
      questionCount: payload.questionCount ?? existing.questionCount,
      isPublished: payload.isPublished ?? existing.isPublished,
      availableQuestionCount: this.countAvailableQuestions(
        existing.courseId,
        nextModuleNumber
      ),
      updatedAt: new Date().toISOString(),
    };
    this.assessments = this.assessments.map((a) => (a.id === id ? updated : a));
    this.persistState();
    return { assessment: updated };
  }

  listExamResults(filters: {
    courseId?: string;
    assessmentId?: string;
  } = {}): { readonly results: readonly AdminExamResultDto[]; readonly total: number } {
    const rows: AdminExamResultDto[] = this.attempts
      .map((att) => {
        const assessment = this.assessments.find((a) => a.id === att.assessmentId);
        if (!assessment) return null;
        return {
          attemptId: att.id,
          assessmentId: att.assessmentId,
          assessmentTitle: assessment.title,
          assessmentType: assessment.assessmentType,
          courseId: assessment.courseId,
          courseTitle: assessment.courseTitle,
          studentId: att.studentId,
          studentCode: att.studentCode,
          studentName: att.studentName,
          enrollmentId: att.enrollmentId,
          enrollmentCode: att.enrollmentCode,
          attemptNumber: att.attemptNumber,
          scoreObtained: att.scoreObtained,
          maxScore: att.maxScore,
          percentage: att.percentage,
          passed: att.passed,
          startedAt: att.startedAt,
          submittedAt: att.submittedAt,
        };
      })
      .filter((r): r is AdminExamResultDto => {
        if (!r) return false;
        if (filters.courseId && r.courseId !== filters.courseId) return false;
        if (filters.assessmentId && r.assessmentId !== filters.assessmentId) {
          return false;
        }
        return true;
      });
    return { results: rows, total: rows.length };
  }

  // -------------------- STUDENT EXAMS --------------------

  listStudentExams(studentId: string = makeUuid(401)): {
    readonly exams: readonly StudentExamListItemDto[];
    readonly total: number;
  } {
    const myEnrollments = this.enrollments.filter((e) => e.studentId === studentId);
    const items: StudentExamListItemDto[] = [];

    for (const enr of myEnrollments) {
      const courseAssessments = this.assessments.filter(
        (a) => a.courseId === enr.courseId && a.isPublished
      );
      const progression = this.evaluateProgressionForStudentCourse(
        enr.courseId,
        studentId
      );
      for (const assessment of courseAssessments) {
        const myAttempts = this.attempts
          .filter(
            (att) =>
              att.studentId === studentId && att.assessmentId === assessment.id
          )
          .sort((a, b) => b.attemptNumber - a.attemptNumber)
          .map((att) => ({
            attemptId: att.id,
            attemptNumber: att.attemptNumber,
            scoreObtained: att.scoreObtained,
            maxScore: att.maxScore,
            percentage: att.percentage,
            passed: att.passed,
            startedAt: att.startedAt,
            submittedAt: att.submittedAt,
          }));
        const submitted = myAttempts.filter((a) => a.submittedAt !== null);
        const bestPercentage =
          submitted.length > 0
            ? Math.max(...submitted.map((a) => a.percentage))
            : null;
        const lockInfo = progression.isAssessmentLocked({
          assessmentType: assessment.assessmentType,
          moduleNumber: assessment.moduleNumber,
        });
        items.push({
          assessmentId: assessment.id,
          courseId: assessment.courseId,
          courseTitle: assessment.courseTitle,
          enrollmentId: enr.enrollmentId,
          enrollmentCode: enr.enrollmentCode,
          title: assessment.title,
          assessmentType: assessment.assessmentType,
          moduleNumber: assessment.moduleNumber,
          durationMinutes: assessment.durationMinutes,
          passingPercentage: assessment.passingPercentage,
          maxAttempts: assessment.maxAttempts,
          questionCount: assessment.questionCount,
          attemptsUsed: myAttempts.length,
          attemptsRemaining: Math.max(
            0,
            assessment.maxAttempts - myAttempts.length
          ),
          bestPercentage,
          passed: submitted.some((a) => a.passed),
          isLocked: lockInfo.locked,
          lockReason: lockInfo.lockReason,
          latestAttempt: myAttempts[0] ?? null,
          attempts: myAttempts,
        });
      }
    }

    return { exams: items, total: items.length };
  }

  startStudentExamAttempt(
    assessmentId: string,
    studentId: string = makeUuid(401)
  ): { readonly attempt: StartedStudentExamAttemptDto } {
    const assessment = this.assessments.find(
      (a) => a.id === assessmentId && a.isPublished
    );
    if (!assessment) {
      throw new Error('Published assessment was not found.');
    }

    const enrollment = this.enrollments.find(
      (e) => e.studentId === studentId && e.courseId === assessment.courseId
    );
    if (!enrollment) {
      throw new Error('Active course enrollment is required to start this exam.');
    }

    const progression = this.evaluateProgressionForStudentCourse(
      assessment.courseId,
      studentId
    );
    const lockCheck = progression.isAssessmentLocked({
      assessmentType: assessment.assessmentType,
      moduleNumber: assessment.moduleNumber,
    });
    if (lockCheck.locked) {
      throw new Error(
        `MODULE_PROGRESSION_LOCKED: ${
          lockCheck.lockReason ??
          'Complete prior module practical assignments and pass module tests (>=33%) before starting this assessment.'
        }`
      );
    }

    const prior = this.attempts.filter(
      (att) => att.studentId === studentId && att.assessmentId === assessmentId
    );
    if (prior.length >= assessment.maxAttempts) {
      throw new Error(
        `Maximum allowed attempts (${assessment.maxAttempts}) have been exhausted.`
      );
    }

    const pool = this.questions.filter(
      (q) =>
        q.courseId === assessment.courseId &&
        q.isActive &&
        (assessment.moduleNumber === null ||
          q.moduleNumber === assessment.moduleNumber)
    );
    if (pool.length === 0) {
      throw new Error(
        'No active questions are configured in the Question Bank for this assessment.'
      );
    }

    // Fisher-Yates randomization of active question pool for each new attempt
    const shuffledPool = [...pool];
    for (let i = shuffledPool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shuffledPool[i]!;
      shuffledPool[i] = shuffledPool[j]!;
      shuffledPool[j] = tmp;
    }
    const selected = shuffledPool.slice(
      0,
      Math.min(assessment.questionCount, shuffledPool.length)
    );
    const totalMarks = selected.reduce((sum, q) => sum + q.marks, 0);
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + assessment.durationMinutes * 60_000
    ).toISOString();

    const stored: StoredAttempt = {
      id: this.nextUuid(),
      studentId: enrollment.studentId,
      studentCode: enrollment.studentCode,
      studentName: enrollment.studentName,
      enrollmentId: enrollment.enrollmentId,
      enrollmentCode: enrollment.enrollmentCode,
      assessmentId: assessment.id,
      attemptNumber: prior.length + 1,
      questionIds: selected.map((q) => q.id),
      answers: {},
      scoreObtained: 0,
      maxScore: totalMarks,
      percentage: 0,
      passed: false,
      startedAt: now.toISOString(),
      submittedAt: null,
    };

    this.attempts = [stored, ...this.attempts];
    this.persistState();

    // Never expose correctOptionIndex or explanation on start
    return {
      attempt: {
        attemptId: stored.id,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        assessmentType: assessment.assessmentType,
        courseId: assessment.courseId,
        courseTitle: assessment.courseTitle,
        enrollmentId: enrollment.enrollmentId,
        attemptNumber: stored.attemptNumber,
        durationMinutes: assessment.durationMinutes,
        passingPercentage: assessment.passingPercentage,
        startedAt: stored.startedAt,
        expiresAt,
        totalMarks,
        questions: selected.map((q) => ({
          id: q.id,
          moduleNumber: q.moduleNumber,
          questionText: q.questionText,
          options: q.options,
          marks: q.marks,
          difficulty: q.difficulty,
        })),
      },
    };
  }

  submitStudentExamAttempt(
    assessmentId: string,
    payload: { attemptId: string; answers: Record<string, number> },
    studentId: string = makeUuid(401)
  ): { readonly result: SubmittedStudentExamResultDto } {
    const attempt = this.attempts.find(
      (att) =>
        att.id === payload.attemptId &&
        att.assessmentId === assessmentId &&
        att.studentId === studentId
    );
    if (!attempt) {
      throw new Error('Exam attempt was not found.');
    }
    if (attempt.submittedAt !== null) {
      throw new Error('This exam attempt has already been submitted.');
    }

    const assessment = this.assessments.find((a) => a.id === assessmentId);
    if (!assessment) throw new Error('Assessment not found.');

    const now = new Date();
    const allowedEndMs =
      new Date(attempt.startedAt).getTime() +
      assessment.durationMinutes * 60_000 +
      60_000;
    if (now.getTime() > allowedEndMs) {
      throw new Error(
        `The ${assessment.durationMinutes}-minute examination window has expired.`
      );
    }

    let scoreObtained = 0;
    let maxScore = 0;
    const breakdown: GradedQuestionBreakdownItem[] = [];
    const sanitizedAnswers: Record<string, number> = {};

    for (const qId of attempt.questionIds) {
      const q = this.questions.find((item) => item.id === qId);
      if (!q) continue;
      maxScore += q.marks;
      const raw = payload.answers[qId];
      const selectedOptionIndex =
        typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 3
          ? raw
          : null;
      if (selectedOptionIndex !== null) {
        sanitizedAnswers[qId] = selectedOptionIndex;
      }
      const isCorrect =
        selectedOptionIndex !== null &&
        selectedOptionIndex === q.correctOptionIndex;
      const marksAwarded = isCorrect ? q.marks : 0;
      scoreObtained += marksAwarded;
      breakdown.push({
        questionId: q.id,
        questionText: q.questionText,
        options: q.options,
        selectedOptionIndex,
        correctOptionIndex: q.correctOptionIndex,
        isCorrect,
        marksAwarded,
        maxMarks: q.marks,
        explanation: q.explanation,
      });
    }

    const passingPercentage = Math.max(MIN_PASS_PCT, assessment.passingPercentage);
    const percentage = roundPct(scoreObtained, maxScore);
    const passed = maxScore > 0 && percentage >= passingPercentage;

    attempt.answers = sanitizedAnswers;
    attempt.scoreObtained = scoreObtained;
    attempt.maxScore = maxScore;
    attempt.percentage = percentage;
    attempt.passed = passed;
    attempt.submittedAt = now.toISOString();
    if (
      assessment.assessmentType === 'MODULE_MCQ' &&
      assessment.moduleNumber !== null &&
      this.lmsBridge?.onModuleExamScored
    ) {
      this.lmsBridge.onModuleExamScored({
        studentId,
        courseId: assessment.courseId,
        moduleNumber: assessment.moduleNumber,
        scoreObtained,
        maxScore,
        passed,
      });
    }
    this.persistState();

    return {
      result: {
        attemptId: attempt.id,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        assessmentType: assessment.assessmentType,
        studentCode: attempt.studentCode,
        enrollmentCode: attempt.enrollmentCode,
        attemptNumber: attempt.attemptNumber,
        scoreObtained,
        maxScore,
        percentage,
        passingPercentage,
        passed,
        grade: passed ? computeGrade(percentage) : 'F',
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        questionBreakdown: breakdown,
      },
    };
  }

  // -------------------- CERTIFICATES & PUBLIC VERIFY --------------------

  private evaluateStagesForEnrollment(
    enr: PreviewEnrollmentRef
  ): {
    stageScores: MarksheetStageScoreDto[];
    allStagesPassed: boolean;
    aggregatePercentage: number;
    passedAssessmentCount: number;
    requiredAssessmentCount: number;
  } {
    const required = this.assessments.filter(
      (a) => a.courseId === enr.courseId && a.isPublished
    );
    if (required.length === 0) {
      return {
        stageScores: [],
        allStagesPassed: false,
        aggregatePercentage: 0,
        passedAssessmentCount: 0,
        requiredAssessmentCount: 0,
      };
    }

    const stageScores: MarksheetStageScoreDto[] = [];
    let totalScore = 0;
    let totalMax = 0;
    let passedCount = 0;

    for (const assessment of required) {
      const submitted = this.attempts
        .filter(
          (att) =>
            att.studentId === enr.studentId &&
            att.assessmentId === assessment.id &&
            att.submittedAt !== null
        )
        .sort((a, b) => b.percentage - a.percentage);

      const best = submitted[0];
      const passReq = Math.max(MIN_PASS_PCT, assessment.passingPercentage);
      if (!best) {
        stageScores.push({
          assessmentId: assessment.id,
          title: assessment.title,
          assessmentType: assessment.assessmentType,
          scoreObtained: 0,
          maxScore: 0,
          percentage: 0,
          passingPercentage: passReq,
          passed: false,
        });
        continue;
      }

      const stagePassed = best.passed && best.percentage >= passReq;
      if (stagePassed) passedCount += 1;
      totalScore += best.scoreObtained;
      totalMax += best.maxScore;

      stageScores.push({
        assessmentId: assessment.id,
        title: assessment.title,
        assessmentType: assessment.assessmentType,
        scoreObtained: best.scoreObtained,
        maxScore: best.maxScore,
        percentage: best.percentage,
        passingPercentage: passReq,
        passed: stagePassed,
      });
    }

    const aggregatePercentage =
      totalMax > 0 ? roundPct(totalScore, totalMax) : 0;
    const allStagesPassed =
      required.length > 0 &&
      passedCount === required.length &&
      aggregatePercentage >= MIN_PASS_PCT;

    return {
      stageScores,
      allStagesPassed,
      aggregatePercentage,
      passedAssessmentCount: passedCount,
      requiredAssessmentCount: required.length,
    };
  }

  listCertificates(filters: {
    courseId?: string;
    status?: CertificateStatus | '';
    search?: string;
  } = {}): {
    readonly certificates: readonly CertificateDetailDto[];
    readonly eligibilityCandidates: readonly CertificateEligibilityCandidateDto[];
    readonly total: number;
  } {
    const searchLower = filters.search?.trim().toLowerCase() ?? '';
    const certs = this.certificates.filter((c) => {
      if (filters.courseId && c.courseId !== filters.courseId) return false;
      if (filters.status && c.status !== filters.status) return false;
      if (
        searchLower &&
        !c.certificateNumber.toLowerCase().includes(searchLower) &&
        !c.studentName.toLowerCase().includes(searchLower) &&
        !c.studentCode.toLowerCase().includes(searchLower) &&
        !c.courseTitle.toLowerCase().includes(searchLower)
      ) {
        return false;
      }
      return true;
    });

    const candidates: CertificateEligibilityCandidateDto[] = this.enrollments
      .filter((enr) => !filters.courseId || enr.courseId === filters.courseId)
      .map((enr) => {
        const evalResult = this.evaluateStagesForEnrollment(enr);
        const existingValid = this.certificates.find(
          (c) => c.enrollmentId === enr.enrollmentId && c.status === 'VALID'
        );
        const feesCleared = enr.balanceDueInr === 0;
        const blockingReasons: string[] = [];

        if (evalResult.requiredAssessmentCount === 0) {
          blockingReasons.push(
            'No published mandatory assessment configured for this course.'
          );
        } else if (!evalResult.allStagesPassed) {
          blockingReasons.push(
            `Required assessments not yet passed (${evalResult.passedAssessmentCount}/${evalResult.requiredAssessmentCount} passed, minimum 33% per stage).`
          );
        }
        if (!feesCleared) {
          blockingReasons.push(
            `Unpaid fee dues of ₹${enr.balanceDueInr.toLocaleString('en-IN')} remaining (Owner override with reason required).`
          );
        }
        if (existingValid) {
          blockingReasons.push(
            `Valid certificate ${existingValid.certificateNumber} is already issued.`
          );
        }

        return {
          studentId: enr.studentId,
          studentCode: enr.studentCode,
          studentName: enr.studentName,
          enrollmentId: enr.enrollmentId,
          enrollmentCode: enr.enrollmentCode,
          courseId: enr.courseId,
          courseTitle: enr.courseTitle,
          requiredAssessmentCount: evalResult.requiredAssessmentCount,
          passedAssessmentCount: evalResult.passedAssessmentCount,
          allStagesPassed: evalResult.allStagesPassed,
          aggregatePercentage: evalResult.aggregatePercentage,
          computedGrade: evalResult.allStagesPassed
            ? computeGrade(evalResult.aggregatePercentage)
            : 'F',
          balanceDueInr: enr.balanceDueInr,
          feesCleared,
          isEligibleWithoutOverride:
            evalResult.allStagesPassed && feesCleared && !existingValid,
          canIssueWithOwnerOverride:
            evalResult.allStagesPassed && !feesCleared && !existingValid,
          blockingReasons,
          existingValidCertificateNumber:
            existingValid?.certificateNumber ?? null,
          stageScores: evalResult.stageScores,
        };
      });

    return {
      certificates: certs,
      eligibilityCandidates: candidates,
      total: certs.length,
    };
  }

  issueCertificate(payload: IssueCertificatePayload): {
    readonly certificate: CertificateDetailDto;
  } {
    const enr = this.enrollments.find(
      (e) =>
        e.enrollmentId === payload.enrollmentId &&
        e.studentId === payload.studentId
    );
    if (!enr) {
      throw new Error('Course enrollment was not found for this student.');
    }

    const existingValid = this.certificates.find(
      (c) => c.enrollmentId === enr.enrollmentId && c.status === 'VALID'
    );
    if (existingValid) {
      throw new Error(
        `A valid certificate (${existingValid.certificateNumber}) has already been issued for this enrollment.`
      );
    }

    const evalResult = this.evaluateStagesForEnrollment(enr);
    if (!evalResult.allStagesPassed) {
      throw new Error(
        `Certificate blocked: student must achieve at least 33% in every mandatory assessment stage (${evalResult.passedAssessmentCount}/${evalResult.requiredAssessmentCount} passed).`
      );
    }

    let usedOverride = false;
    let overrideReason: string | null = null;
    if (enr.balanceDueInr > 0) {
      if (!payload.ownerFeeOverride) {
        throw new Error(
          `Certificate blocked: student has ₹${enr.balanceDueInr.toLocaleString('en-IN')} unpaid dues. Clear dues or apply an OWNER override with audit reason.`
        );
      }
      const trimmed = payload.ownerFeeOverrideReason?.trim() ?? '';
      if (trimmed.length < 8) {
        throw new Error(
          'An explicit audit reason (at least 8 characters) is required for OWNER fee override.'
        );
      }
      usedOverride = true;
      overrideReason = trimmed;
    }

    this.certSeq += 1;
    const year = new Date().getUTCFullYear();
    const certificateNumber = `EE-CERT-${year}-${String(this.certSeq).padStart(5, '0')}`;
    const created: CertificateDetailDto = {
      id: this.nextUuid(),
      certificateNumber,
      studentId: enr.studentId,
      studentCode: enr.studentCode,
      studentName: enr.studentName,
      enrollmentId: enr.enrollmentId,
      enrollmentCode: enr.enrollmentCode,
      courseId: enr.courseId,
      courseTitle: enr.courseTitle,
      grade: computeGrade(evalResult.aggregatePercentage),
      percentage: evalResult.aggregatePercentage,
      resultLabel: 'PASS',
      issuedAt: new Date().toISOString(),
      issuedBy: makeUuid(1),
      issuedByLabel: 'Ashish Verma (Preview Owner)',
      feeOverrideByOwner: usedOverride,
      feeOverrideReason: overrideReason,
      status: 'VALID',
      revocationReason: null,
      revokedAt: null,
      stageScores: evalResult.stageScores,
    };

    this.certificates = [created, ...this.certificates];
    this.persistState();
    return { certificate: created };
  }

  revokeCertificate(
    certificateId: string,
    revocationReason: string
  ): { readonly certificate: CertificateDetailDto } {
    const trimmed = revocationReason.trim();
    if (trimmed.length < 8) {
      throw new Error('Revocation reason must be at least 8 characters.');
    }
    const existing = this.certificates.find((c) => c.id === certificateId);
    if (!existing) throw new Error('Certificate was not found.');
    if (existing.status === 'REVOKED') {
      throw new Error('Certificate has already been revoked.');
    }
    const updated: CertificateDetailDto = {
      ...existing,
      status: 'REVOKED',
      revocationReason: trimmed,
      revokedAt: new Date().toISOString(),
    };
    this.certificates = this.certificates.map((c) =>
      c.id === certificateId ? updated : c
    );
    this.persistState();
    return { certificate: updated };
  }

  correctAndReissueCertificate(
    certificateId: string,
    payload: {
      readonly correctionReason: string;
      readonly correctedStudentName?: string;
      readonly correctedPercentage?: number;
    }
  ): {
    readonly revokedCertificate: CertificateDetailDto;
    readonly reissuedCertificate: CertificateDetailDto;
  } {
    const trimmedReason = payload.correctionReason.trim();
    if (trimmedReason.length < 8) {
      throw new Error('Correction reason must be at least 8 characters.');
    }
    if (/\bnsdc\b/i.test(trimmedReason) || /\bnsdc\b/i.test(payload.correctedStudentName ?? '')) {
      throw new Error('Unapproved external agency abbreviations are not permitted on certificates.');
    }
    const existing = this.certificates.find((c) => c.id === certificateId);
    if (!existing) throw new Error('Certificate was not found.');
    if (existing.status === 'REVOKED') {
      throw new Error('Revoked certificates cannot be corrected; issue a new certificate instead.');
    }

    const nextStudentName = (payload.correctedStudentName ?? existing.studentName)
      .replace(/[<>]/g, '')
      .trim();
    if (nextStudentName.length < 2) {
      throw new Error('Corrected student name must be at least 2 characters.');
    }

    const nextPercentage =
      payload.correctedPercentage !== undefined && Number.isFinite(payload.correctedPercentage)
        ? Math.max(33, Math.min(100, Math.round(payload.correctedPercentage * 100) / 100))
        : existing.percentage;

    const nowIso = new Date().toISOString();
    this.certSeq += 1;
    const year = new Date().getUTCFullYear();
    const newCertNumber = `EE-CERT-${year}-${String(this.certSeq).padStart(5, '0')}`;

    const revoked: CertificateDetailDto = {
      ...existing,
      status: 'REVOKED',
      revocationReason: `Superseded by corrected certificate ${newCertNumber}: ${trimmedReason}`,
      revokedAt: nowIso,
    };

    const reissued: CertificateDetailDto = {
      ...existing,
      id: this.nextUuid(),
      certificateNumber: newCertNumber,
      studentName: nextStudentName,
      percentage: nextPercentage,
      grade: computeGrade(nextPercentage),
      issuedAt: nowIso,
      status: 'VALID',
      revocationReason: null,
      revokedAt: null,
    };

    this.certificates = [
      reissued,
      ...this.certificates.map((c) => (c.id === certificateId ? revoked : c)),
    ];
    this.persistState();
    return {
      revokedCertificate: revoked,
      reissuedCertificate: reissued,
    };
  }

  listStudentCertificates(studentId: string = makeUuid(401)): {
    readonly certificates: readonly CertificateDetailDto[];
    readonly total: number;
  } {
    const resolvedId = this.resolveExamStudentId(studentId);
    const list = this.certificates.filter((c) => c.studentId === resolvedId);
    return { certificates: list, total: list.length };
  }

  listStudentCertificateEligibility(studentId: string = makeUuid(401)): {
    readonly eligibility: readonly CertificateEligibilityCandidateDto[];
  } {
    const resolvedId = this.resolveExamStudentId(studentId);
    const myEnrollments = this.enrollments.filter(
      (enr) => enr.studentId === resolvedId
    );
    const eligibility: CertificateEligibilityCandidateDto[] = myEnrollments.map(
      (enr) => {
        const evalResult = this.evaluateStagesForEnrollment(enr);
        const existingValid = this.certificates.find(
          (c) => c.enrollmentId === enr.enrollmentId && c.status === 'VALID'
        );
        const feesCleared = enr.balanceDueInr === 0;
        const blockingReasons: string[] = [];

        if (evalResult.requiredAssessmentCount === 0) {
          blockingReasons.push(
            'No published mandatory assessment configured for this course.'
          );
        } else if (!evalResult.allStagesPassed) {
          blockingReasons.push(
            `Complete remaining required online exams (${evalResult.passedAssessmentCount}/${evalResult.requiredAssessmentCount} passed, minimum 33% per stage).`
          );
        }
        if (!feesCleared) {
          blockingReasons.push(
            `Clear remaining course fee dues of ₹${enr.balanceDueInr.toLocaleString('en-IN')} to release certificate.`
          );
        }
        if (existingValid) {
          blockingReasons.push(
            `Valid certificate ${existingValid.certificateNumber} issued.`
          );
        }

        return {
          studentId: enr.studentId,
          studentCode: enr.studentCode,
          studentName: enr.studentName,
          enrollmentId: enr.enrollmentId,
          enrollmentCode: enr.enrollmentCode,
          courseId: enr.courseId,
          courseTitle: enr.courseTitle,
          requiredAssessmentCount: evalResult.requiredAssessmentCount,
          passedAssessmentCount: evalResult.passedAssessmentCount,
          allStagesPassed: evalResult.allStagesPassed,
          aggregatePercentage: evalResult.aggregatePercentage,
          computedGrade: evalResult.allStagesPassed
            ? computeGrade(evalResult.aggregatePercentage)
            : 'F',
          balanceDueInr: enr.balanceDueInr,
          feesCleared,
          isEligibleWithoutOverride:
            evalResult.allStagesPassed && feesCleared && !existingValid,
          canIssueWithOwnerOverride:
            evalResult.allStagesPassed && !feesCleared && !existingValid,
          blockingReasons,
          existingValidCertificateNumber:
            existingValid?.certificateNumber ?? null,
          stageScores: evalResult.stageScores,
        };
      }
    );
    return { eligibility };
  }

  listStudentAttemptHistory(studentId: string = makeUuid(401)): readonly {
    readonly attemptId: string;
    readonly assessmentTitle: string;
    readonly courseTitle: string;
    readonly attemptNumber: number;
    readonly scoreObtained: number;
    readonly maxScore: number;
    readonly percentage: number;
    readonly passed: boolean;
    readonly submittedAt: string;
  }[] {
    const resolvedId = this.resolveExamStudentId(studentId);
    return this.attempts
      .filter((att) => att.studentId === resolvedId && att.submittedAt !== null)
      .map((att) => {
        const assessment = this.assessments.find(
          (a) => a.id === att.assessmentId
        );
        return {
          attemptId: att.id,
          assessmentTitle: assessment?.title ?? 'Online Assessment',
          courseTitle: assessment?.courseTitle ?? 'Enrolled Course',
          attemptNumber: att.attemptNumber,
          scoreObtained: att.scoreObtained,
          maxScore: att.maxScore,
          percentage: att.percentage,
          passed: att.passed,
          submittedAt: att.submittedAt!,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );
  }

  // -------------------- BULK WORKSHOP CERTIFICATES --------------------

  listWorkshopCertificates(filters: {
    institution?: string;
    batchId?: string;
    status?: CertificateStatus | '';
    search?: string;
  } = {}): {
    readonly certificates: readonly WorkshopCertificateDto[];
    readonly total: number;
  } {
    const q = (filters.search ?? '').trim().toLowerCase();
    const inst = (filters.institution ?? '').trim().toLowerCase();
    const batch = (filters.batchId ?? '').trim().toLowerCase();

    const list = this.workshopCertificates.filter((item) => {
      if (filters.status && item.status !== filters.status) return false;
      if (inst && !item.institutionName.toLowerCase().includes(inst)) {
        return false;
      }
      if (batch && item.batchId.toLowerCase() !== batch) return false;
      if (q) {
        const hay =
          `${item.certificateNumber} ${item.participantName} ${item.workshopTitle} ${item.institutionName} ${item.batchId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return {
      certificates: list.map((c) => ({ ...c })),
      total: list.length,
    };
  }

  bulkGenerateWorkshopCertificates(
    payload: BulkGenerateWorkshopCertificatesPayload
  ): BulkGenerateWorkshopCertificatesResultDto {
    if (!Array.isArray(payload.rows) || payload.rows.length === 0) {
      throw new Error('Provide at least one participant row to generate workshop certificates.');
    }
    if (payload.rows.length > 500) {
      throw new Error('Maximum 500 workshop certificates can be generated per batch.');
    }

    const nowIso = new Date().toISOString();
    const year = new Date().getUTCFullYear();
    const cleanTag = (payload.batchLabel ?? '')
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 8)
      .toUpperCase();
    const batchCode = String(this.workshopCertSeq + 1).padStart(3, '0');
    const batchId = cleanTag
      ? `WS-${year}-${cleanTag}-${batchCode}`
      : `WS-BATCH-${year}-${batchCode}`;

    const generated: WorkshopCertificateDto[] = [];
    const skippedRows: { rowIndex: number; reason: string }[] = [];

    payload.rows.forEach((row, idx) => {
      const participantName = row.participantName.trim();
      const workshopTitle = row.workshopTitle.trim();
      const institutionName = row.institutionName.trim();
      const workshopDate = row.workshopDate.trim();
      if (!participantName || !workshopTitle || !institutionName || !workshopDate) {
        skippedRows.push({
          rowIndex: idx + 1,
          reason: 'Missing required participant, workshop, institution, or date.',
        });
        return;
      }

      this.workshopCertSeq += 1;
      const certNum = `EE-WS-${year}-${String(this.workshopCertSeq).padStart(5, '0')}`;
      const record: WorkshopCertificateDto = {
        id: this.nextUuid(),
        certificateNumber: certNum,
        batchId,
        participantName,
        workshopTitle,
        institutionName,
        workshopDate,
        durationOrCredits: (row.durationOrCredits ?? '').trim() || '1 Day Workshop',
        remarks: (row.remarks ?? '').trim() || null,
        issuedAt: nowIso,
        issuedBy: makeUuid(1),
        issuedByLabel: 'Ashish Verma (Founder & Director)',
        status: 'VALID',
        revocationReason: null,
        revokedAt: null,
      };
      this.workshopCertificates = [record, ...this.workshopCertificates];
      generated.push(record);
    });

    this.persistState();
    return {
      batchId,
      generatedCount: generated.length,
      certificates: generated,
      skippedRows,
    };
  }

  revokeWorkshopCertificate(
    certificateId: string,
    revocationReason: string
  ): { readonly certificate: WorkshopCertificateDto } {
    const trimmed = revocationReason.trim();
    if (trimmed.length < 8) {
      throw new Error('Revocation reason must be at least 8 characters.');
    }
    const existing = this.workshopCertificates.find((c) => c.id === certificateId);
    if (!existing) {
      throw new Error('Workshop certificate was not found.');
    }
    if (existing.status === 'REVOKED') {
      throw new Error('Workshop certificate has already been revoked.');
    }
    const updated: WorkshopCertificateDto = {
      ...existing,
      status: 'REVOKED',
      revocationReason: trimmed,
      revokedAt: new Date().toISOString(),
    };
    this.workshopCertificates = this.workshopCertificates.map((c) =>
      c.id === certificateId ? updated : c
    );
    this.persistState();
    return { certificate: updated };
  }

  /**
   * STRICT ZERO-PII PUBLIC VERIFICATION PROJECTION
   */
  verifyPublicCertificate(
    certificateNumber: string
  ): PublicCertificateVerificationResult {
    const normalized = certificateNumber.trim().toUpperCase();
    const match = this.certificates.find(
      (c) => c.certificateNumber.toUpperCase() === normalized
    );
    if (match) {
      return {
        found: true,
        status: match.status,
        certificate: {
          certificateNumber: match.certificateNumber,
          studentName: match.studentName,
          courseName: match.courseTitle,
          issuedAt: match.issuedAt,
          grade: match.grade,
          result: 'PASS',
          status: match.status,
          certificateKind: 'COURSE',
          ...(match.status === 'REVOKED'
            ? {
                revokedAt: match.revokedAt,
                revocationReason: match.revocationReason,
              }
            : {}),
        },
      };
    }

    const wsMatch = this.workshopCertificates.find(
      (c) => c.certificateNumber.toUpperCase() === normalized
    );
    if (wsMatch) {
      return {
        found: true,
        status: wsMatch.status,
        certificate: {
          certificateNumber: wsMatch.certificateNumber,
          studentName: wsMatch.participantName,
          courseName: wsMatch.workshopTitle,
          issuedAt: wsMatch.issuedAt,
          grade: 'A',
          result: 'PASS',
          status: wsMatch.status,
          certificateKind: 'WORKSHOP',
          institutionName: wsMatch.institutionName,
          workshopDate: wsMatch.workshopDate,
          durationOrCredits: wsMatch.durationOrCredits,
          remarks: wsMatch.remarks,
          ...(wsMatch.status === 'REVOKED'
            ? {
                revokedAt: wsMatch.revokedAt,
                revocationReason: wsMatch.revocationReason,
              }
            : {}),
        },
      };
    }

    return { found: false, status: 'NOT_FOUND', certificate: null };
  }
}

export const devPreviewExamsStore = new DevPreviewExamsStore();

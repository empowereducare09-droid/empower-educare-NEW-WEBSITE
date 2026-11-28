import {
  AlertCircle,
  Award,
  Ban,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { CertificatePreviewModal } from '../../components/certificates/CertificatePreviewModal';
import { listPublicCourses } from '../../services/courseService';
import { useAdminAuth } from '../context/AdminAuthContext';
import { AdminApiError, adminApi } from '../services/adminApi';
import type {
  AdminExamResultDto,
  AssessmentDto,
  AssessmentType,
  BulkImportQuestionsResultDto,
  CertificateDetailDto,
  CertificateEligibilityCandidateDto,
  CertificateStatus,
  ExamDifficulty,
  ExamQuestionDto,
} from '../types';
import { formatDateTime } from '../utils/formatDateTime';
import { BulkWorkshopCertificatesPanel } from '../components/BulkWorkshopCertificatesPanel';
import {
  downloadSampleQuestionsTemplate,
  parseQuestionImportFile,
  type ParsedQuestionImportFileResult,
} from '../utils/questionBulkImport';

type ExamsTab =
  | 'questions'
  | 'assessments'
  | 'results'
  | 'certificates'
  | 'workshops';

export function AdminExamsCertificatesPage() {
  const { user, hasPermission } = useAdminAuth();
  const canManageAssessments = hasPermission('assessments.manage');
  const canManageCertificates =
    hasPermission('certificates.manage') || canManageAssessments;
  const isOwner = user?.roles.includes('OWNER') ?? false;

  const courses = useMemo(() => listPublicCourses(), []);
  const defaultCourseId = courses[0]?.id ?? '';

  const [activeTab, setActiveTab] = useState<ExamsTab>('certificates');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [courseFilter, setCourseFilter] = useState('');
  const [questionSearch, setQuestionSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<ExamDifficulty | ''>(
    ''
  );
  const [certStatusFilter, setCertStatusFilter] = useState<
    CertificateStatus | ''
  >('');
  const [certSearch, setCertSearch] = useState('');

  // Data
  const [questions, setQuestions] = useState<readonly ExamQuestionDto[]>([]);
  const [assessments, setAssessments] = useState<readonly AssessmentDto[]>([]);
  const [results, setResults] = useState<readonly AdminExamResultDto[]>([]);
  const [certificates, setCertificates] = useState<
    readonly CertificateDetailDto[]
  >([]);
  const [candidates, setCandidates] = useState<
    readonly CertificateEligibilityCandidateDto[]
  >([]);

  // Question Modal State
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [qCourseId, setQCourseId] = useState(defaultCourseId);
  const [qModuleNumber, setQModuleNumber] = useState(1);
  const [qText, setQText] = useState('');
  const [qOpt0, setQOpt0] = useState('');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qCorrectIdx, setQCorrectIdx] = useState(0);
  const [qMarks, setQMarks] = useState(2);
  const [qDifficulty, setQDifficulty] = useState<ExamDifficulty>('MEDIUM');
  const [qExplanation, setQExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Bulk Import Modal State
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [bulkFileName, setBulkFileName] = useState<string | null>(null);
  const [bulkParsed, setBulkParsed] =
    useState<ParsedQuestionImportFileResult | null>(null);
  const [bulkParseError, setBulkParseError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] =
    useState<BulkImportQuestionsResultDto | null>(null);

  // Assessment Modal State
  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [aCourseId, setACourseId] = useState(defaultCourseId);
  const [aTitle, setATitle] = useState('');
  const [aType, setAType] = useState<AssessmentType>('FINAL_EXAM');
  const [aModuleNumber, setAModuleNumber] = useState<string>('');
  const [aDuration, setADuration] = useState(30);
  const [aPassingPct, setAPassingPct] = useState(33);
  const [aMaxAttempts, setAMaxAttempts] = useState(3);
  const [aQuestionCount, setAQuestionCount] = useState(10);
  const [aPublished, setAPublished] = useState(true);

  // Preview / Override / Revoke Modals
  const [previewCert, setPreviewCert] = useState<{
    cert: CertificateDetailDto;
    tab: 'certificate' | 'marksheet';
  } | null>(null);
  const [overrideCandidate, setOverrideCandidate] =
    useState<CertificateEligibilityCandidateDto | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<CertificateDetailDto | null>(
    null
  );
  const [revokeReason, setRevokeReason] = useState('');
  const [correctTarget, setCorrectTarget] =
    useState<CertificateDetailDto | null>(null);
  const [correctReason, setCorrectReason] = useState('');
  const [correctStudentName, setCorrectStudentName] = useState('');
  const [correctPercentage, setCorrectPercentage] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [qRes, aRes, rRes, cRes] = await Promise.all([
        adminApi.listExamQuestions({
          courseId: courseFilter || undefined,
          difficulty: difficultyFilter || undefined,
          search: questionSearch || undefined,
        }),
        adminApi.listAssessments({
          courseId: courseFilter || undefined,
        }),
        adminApi.listExamResults({
          courseId: courseFilter || undefined,
        }),
        adminApi.listCertificates({
          courseId: courseFilter || undefined,
          status: certStatusFilter || undefined,
          search: certSearch || undefined,
        }),
      ]);
      setQuestions(qRes.questions);
      setAssessments(aRes.assessments);
      setResults(rRes.results);
      setCertificates(cRes.certificates);
      setCandidates(cRes.eligibilityCandidates);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load examination and certificate records.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    courseFilter,
    difficultyFilter,
    questionSearch,
    certStatusFilter,
    certSearch,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateQuestion = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await adminApi.createExamQuestion({
        courseId: qCourseId || defaultCourseId,
        moduleNumber: Number(qModuleNumber) || 1,
        questionText: qText.trim(),
        options: [qOpt0.trim(), qOpt1.trim(), qOpt2.trim(), qOpt3.trim()],
        correctOptionIndex: qCorrectIdx,
        marks: Number(qMarks) || 2,
        explanation: qExplanation.trim() || null,
        difficulty: qDifficulty,
        isActive: true,
      });
      setQuestionModalOpen(false);
      setQText('');
      setQOpt0('');
      setQOpt1('');
      setQOpt2('');
      setQOpt3('');
      setQExplanation('');
      setFeedback('Question added to the Examination Question Bank.');
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save question.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetBulkImportModal = () => {
    setBulkFileName(null);
    setBulkParsed(null);
    setBulkParseError(null);
    setBulkResult(null);
  };

  const handleBulkFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkParseError(null);
    setBulkResult(null);
    setBulkFileName(file.name);
    try {
      const parsed = await parseQuestionImportFile(file);
      setBulkParsed(parsed);
    } catch (err) {
      setBulkParsed(null);
      setBulkParseError(
        err instanceof Error
          ? err.message
          : 'Unable to parse uploaded Excel or CSV file.'
      );
    }
  };

  const handleConfirmBulkImport = async () => {
    if (!bulkParsed || bulkParsed.validRows.length === 0) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    setBulkParseError(null);
    try {
      const res = await adminApi.bulkImportExamQuestions({
        sourceFileType: bulkParsed.fileType,
        rows: bulkParsed.validRows.map((row) => ({
          courseId: row.courseId,
          courseCode: row.courseCode,
          slug: row.slug,
          moduleNumber: row.moduleNumber,
          questionText: row.questionText,
          options: row.options,
          correctOptionIndex: row.correctOptionIndex,
          marks: row.marks,
          difficulty: row.difficulty,
          explanation: row.explanation,
          isActive: true,
        })),
      });
      setBulkResult(res);
      setFeedback(
        `Bulk import completed: ${res.importedCount} MCQ question(s) added${
          res.skippedCount > 0 ? `, ${res.skippedCount} skipped` : ''
        }.`
      );
      setActiveTab('questions');
      await loadAll();
    } catch (err) {
      setBulkParseError(
        err instanceof Error ? err.message : 'Bulk MCQ import failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleQuestionActive = async (q: ExamQuestionDto) => {
    setError(null);
    try {
      await adminApi.updateExamQuestion(q.id, { isActive: !q.isActive });
      setFeedback(
        `Question ${!q.isActive ? 'activated' : 'deactivated'} in Question Bank.`
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update question.'
      );
    }
  };

  const handleCreateAssessment = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await adminApi.createAssessment({
        courseId: aCourseId || defaultCourseId,
        title: aTitle.trim(),
        assessmentType: aType,
        moduleNumber:
          aType === 'MODULE_MCQ' && aModuleNumber.trim()
            ? Number(aModuleNumber)
            : null,
        durationMinutes: Number(aDuration) || 30,
        passingPercentage: Math.max(33, Number(aPassingPct) || 33),
        maxAttempts: Number(aMaxAttempts) || 3,
        questionCount: Number(aQuestionCount) || 10,
        isPublished: aPublished,
      });
      setAssessmentModalOpen(false);
      setATitle('');
      setFeedback('Online assessment created and audit-logged.');
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create assessment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAssessmentPublish = async (a: AssessmentDto) => {
    setError(null);
    try {
      await adminApi.updateAssessment(a.id, { isPublished: !a.isPublished });
      setFeedback(
        `Assessment "${a.title}" ${!a.isPublished ? 'published to Student Portal' : 'moved to draft'}.`
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update assessment.'
      );
    }
  };

  const handleIssueCertificate = async (
    candidate: CertificateEligibilityCandidateDto,
    ownerFeeOverride = false,
    ownerFeeOverrideReason?: string
  ) => {
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const { certificate } = await adminApi.issueCertificate({
        studentId: candidate.studentId,
        enrollmentId: candidate.enrollmentId,
        courseId: candidate.courseId,
        ownerFeeOverride,
        ownerFeeOverrideReason,
      });
      setOverrideCandidate(null);
      setOverrideReason('');
      setFeedback(
        `Official QR Certificate ${certificate.certificateNumber} issued to ${certificate.studentName} (Grade ${certificate.grade}).`
      );
      setPreviewCert({ cert: certificate, tab: 'certificate' });
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to issue certificate.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRevoke = async (e: FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const { certificate } = await adminApi.revokeCertificate(
        revokeTarget.id,
        { revocationReason: revokeReason.trim() }
      );
      setRevokeTarget(null);
      setRevokeReason('');
      setFeedback(
        `Certificate ${certificate.certificateNumber} has been REVOKED and audit-logged.`
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to revoke certificate.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCorrection = async (e: FormEvent) => {
    e.preventDefault();
    if (!correctTarget) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const parsedPct =
        correctPercentage.trim() !== ''
          ? Number(correctPercentage.trim())
          : undefined;
      const { revokedCertificate, reissuedCertificate } =
        await adminApi.correctAndReissueCertificate(correctTarget.id, {
          correctionReason: correctReason.trim(),
          correctedStudentName:
            correctStudentName.trim() !== correctTarget.studentName
              ? correctStudentName.trim()
              : undefined,
          correctedPercentage:
            parsedPct !== undefined && Number.isFinite(parsedPct)
              ? parsedPct
              : undefined,
        });
      setCorrectTarget(null);
      setCorrectReason('');
      setCorrectStudentName('');
      setCorrectPercentage('');
      setFeedback(
        `Certificate ${revokedCertificate.certificateNumber} revoked & corrected certificate ${reissuedCertificate.certificateNumber} issued with audit trail.`
      );
      setPreviewCert({ cert: reissuedCertificate, tab: 'certificate' });
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to correct and reissue certificate.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const validCertCount = certificates.filter((c) => c.status === 'VALID').length;
  const passedAttemptsCount = results.filter((r) => r.passed).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#174A85]">
              <Award className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
              Phase 7 · Examination & Verifiable Certificate Lifecycle
            </div>
            <h2 className="text-xl font-bold text-[#0B1F3A]">
              Online Assessments, Question Bank & QR Certificates
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] max-w-3xl">
              Enforces Master Blueprint v3.0 academic integrity: minimum 33%
              required in every mandatory stage and overall aggregate, full fee
              clearance (unless overridden by OWNER with audit reason), and
              instant QR-verifiable certificates with zero PII exposure.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            {canManageAssessments && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    resetBulkImportModal();
                    setBulkImportOpen(true);
                  }}
                  data-testid="open-bulk-import-mcq-button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Bulk Import Excel / CSV
                </button>
                <button
                  type="button"
                  onClick={() => setQuestionModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#174A85] bg-[#F0F7FF] px-3 py-2 text-xs font-semibold text-[#174A85] hover:bg-[#E0EFFF] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add MCQ Question
                </button>
                <button
                  type="button"
                  onClick={() => setAssessmentModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Schedule Exam
                </button>
              </>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#64748B]">
              Question Bank
            </p>
            <p className="mt-1 text-2xl font-bold text-[#0B1F3A]">
              {questions.length}
            </p>
            <p className="text-[11px] text-[#64748B]">Active course MCQs</p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#64748B]">
              Published Exams
            </p>
            <p className="mt-1 text-2xl font-bold text-[#174A85]">
              {assessments.filter((a) => a.isPublished).length} /{' '}
              {assessments.length}
            </p>
            <p className="text-[11px] text-[#64748B]">
              Module MCQs & Final Exams
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#64748B]">
              Graded Attempts
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              {passedAttemptsCount} / {results.length}
            </p>
            <p className="text-[11px] text-[#64748B]">
              Passed (&ge;33% criteria)
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#64748B]">
              Valid QR Certificates
            </p>
            <p className="mt-1 text-2xl font-bold text-[#0B1F3A]">
              {validCertCount}
            </p>
            <p className="text-[11px] text-[#64748B]">
              Verifiable via /verify
            </p>
          </div>
        </div>
      </div>

      {/* Feedback & Errors */}
      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Course Filter & Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CBD5E1] pb-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist">
          {(
            [
              {
                id: 'certificates',
                label: 'Certificates & Eligibility',
                icon: Award,
              },
              {
                id: 'workshops',
                label: 'Bulk Workshop Certificates',
                icon: FileSpreadsheet,
              },
              {
                id: 'assessments',
                label: 'Assessments & Exams',
                icon: ClipboardCheck,
              },
              {
                id: 'questions',
                label: 'Question Bank',
                icon: HelpCircle,
              },
              {
                id: 'results',
                label: 'Student Exam Results',
                icon: FileSpreadsheet,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B1F3A] text-white shadow-xs'
                    : 'border border-[#CBD5E1] bg-white text-[#0B1F3A] hover:bg-[#F8FAFC]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
          <select
            aria-label="Filter by course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0B1F3A]"
          >
            <option value="">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TAB 1: CERTIFICATES & ELIGIBILITY */}
      {activeTab === 'certificates' && (
        <div className="space-y-6">
          {/* Eligibility Queue */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Certificate Eligibility Queue
                </h3>
                <p className="text-xs text-[#64748B]">
                  Automated server-side verification of 33% stage pass rule &
                  fee ledger clearance.
                </p>
              </div>
              <span className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#174A85]">
                {candidates.length} Enrollments Checked
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Course</th>
                    <th className="px-4 py-3 font-semibold">Exam Criteria</th>
                    <th className="px-4 py-3 font-semibold">Fee Clearance</th>
                    <th className="px-4 py-3 font-semibold">Eligibility</th>
                    <th className="px-4 py-3 font-semibold text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {candidates.map((cand) => (
                    <tr key={cand.enrollmentId} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0B1F3A]">
                          {cand.studentName}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {cand.studentCode} · {cand.enrollmentCode}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#0B1F3A]">
                        {cand.courseTitle}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                            cand.allStagesPassed
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {cand.passedAssessmentCount}/
                          {cand.requiredAssessmentCount} Stages ·{' '}
                          {cand.aggregatePercentage.toFixed(1)}%
                          {cand.allStagesPassed
                            ? ` (Grade ${cand.computedGrade})`
                            : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {cand.feesCleared ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            Cleared (₹0 Due)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 border border-rose-200">
                            <ShieldAlert className="h-3 w-3" />₹
                            {cand.balanceDueInr.toLocaleString('en-IN')} Due
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        {cand.existingValidCertificateNumber ? (
                          <span className="font-mono text-[11px] font-semibold text-[#174A85]">
                            Issued: {cand.existingValidCertificateNumber}
                          </span>
                        ) : cand.isEligibleWithoutOverride ? (
                          <span className="text-emerald-700 font-semibold">
                            Ready to Issue
                          </span>
                        ) : (
                          <p className="text-[11px] text-[#64748B]">
                            {cand.blockingReasons[0]}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {cand.existingValidCertificateNumber ? (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            Verified
                          </span>
                        ) : cand.isEligibleWithoutOverride &&
                          canManageCertificates ? (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleIssueCertificate(cand)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#174A85] cursor-pointer"
                          >
                            <Award className="h-3.5 w-3.5" />
                            Issue Certificate
                          </button>
                        ) : cand.canIssueWithOwnerOverride && isOwner ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOverrideCandidate(cand);
                              setOverrideReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Owner Override
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                            Blocked
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {candidates.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-xs text-[#64748B]"
                      >
                        No enrollments found for this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Issued & Revoked Certificates Register */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Issued & Revoked Certificates Register
                </h3>
                <p className="text-xs text-[#64748B]">
                  Preview, print, or save paperless PDF Certificates &
                  Marksheets with scannable QR codes.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" />
                  <input
                    type="text"
                    value={certSearch}
                    onChange={(e) => setCertSearch(e.target.value)}
                    placeholder="Search EE-CERT or student…"
                    className="rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-3 py-1.5 text-xs text-[#0B1F3A]"
                  />
                </div>
                <select
                  aria-label="Filter certificate status"
                  value={certStatusFilter}
                  onChange={(e) =>
                    setCertStatusFilter(
                      e.target.value as CertificateStatus | ''
                    )
                  }
                  className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A]"
                >
                  <option value="">All Statuses</option>
                  <option value="VALID">VALID</option>
                  <option value="REVOKED">REVOKED</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Certificate No.</th>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Course</th>
                    <th className="px-4 py-3 font-semibold">Grade / %</th>
                    <th className="px-4 py-3 font-semibold">Issued (IST)</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">
                      Documents & Control
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {certificates.map((cert) => (
                    <tr key={cert.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 font-mono font-bold text-[#174A85]">
                        {cert.certificateNumber}
                        {cert.feeOverrideByOwner && (
                          <span className="mt-1 block w-fit rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-amber-800 border border-amber-200">
                            Owner Fee Override
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0B1F3A]">
                          {cert.studentName}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {cert.studentCode}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#0B1F3A]">
                        {cert.courseTitle}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#0B1F3A]">
                        Grade {cert.grade} ({cert.percentage.toFixed(1)}%)
                      </td>
                      <td className="px-4 py-3 text-[#475569]">
                        {formatDateTime(cert.issuedAt)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                            cert.status === 'VALID'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}
                        >
                          {cert.status}
                        </span>
                        {cert.revocationReason && (
                          <p className="mt-1 text-[10px] text-rose-700 max-w-[180px] truncate">
                            {cert.revocationReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewCert({ cert, tab: 'certificate' })
                            }
                            className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            Certificate
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewCert({ cert, tab: 'marksheet' })
                            }
                            className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer"
                          >
                            Marksheet
                          </button>
                          {cert.status === 'VALID' && canManageCertificates && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setCorrectTarget(cert);
                                  setCorrectReason('');
                                  setCorrectStudentName(cert.studentName);
                                  setCorrectPercentage(
                                    String(cert.percentage)
                                  );
                                }}
                                data-testid={`correct-cert-${cert.certificateNumber}`}
                                className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                                Correct &amp; Reissue
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRevokeTarget(cert);
                                  setRevokeReason('');
                                }}
                                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                              >
                                <Ban className="h-3 w-3" />
                                Revoke
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {certificates.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-xs text-[#64748B]"
                      >
                        No certificates match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ASSESSMENTS */}
      {activeTab === 'assessments' && (
        <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Configured Online Assessments
              </h3>
              <p className="text-xs text-[#64748B]">
                Published assessments appear automatically in the Student
                Learning Portal for enrolled learners.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Assessment Title</th>
                  <th className="px-4 py-3 font-semibold">Course</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Rules</th>
                  <th className="px-4 py-3 font-semibold">Bank Coverage</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  {canManageAssessments && (
                    <th className="px-4 py-3 font-semibold text-right">
                      Control
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {assessments.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3 font-semibold text-[#0B1F3A]">
                      {a.title}
                    </td>
                    <td className="px-4 py-3 text-[#475569]">
                      {a.courseTitle}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold text-[#174A85]">
                        {a.assessmentType === 'FINAL_EXAM'
                          ? 'Final Exam'
                          : `Module ${a.moduleNumber ?? 1} MCQ`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#334155]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-[#64748B]" />
                        {a.durationMinutes} min · Pass &ge;{a.passingPercentage}%
                        · Max {a.maxAttempts} attempts
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#0B1F3A]">
                      {a.availableQuestionCount} / {a.questionCount} Qs
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                          a.isPublished
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {a.isPublished ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    {canManageAssessments && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleToggleAssessmentPublish(a)}
                          className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
                        >
                          {a.isPublished ? 'Unpublish' : 'Publish'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: QUESTION BANK */}
      {activeTab === 'questions' && (
        <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Course-Wise MCQ Question Bank
              </h3>
              <p className="text-xs text-[#64748B]">
                Correct answer indices remain strictly server-side during active
                student exam sessions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" />
                <input
                  type="text"
                  value={questionSearch}
                  onChange={(e) => setQuestionSearch(e.target.value)}
                  placeholder="Search question text…"
                  className="rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-3 py-1.5 text-xs text-[#0B1F3A]"
                />
              </div>
              <select
                aria-label="Filter difficulty"
                value={difficultyFilter}
                onChange={(e) =>
                  setDifficultyFilter(e.target.value as ExamDifficulty | '')
                }
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A]"
              >
                <option value="">All Difficulty</option>
                <option value="EASY">EASY</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HARD">HARD</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            {questions.map((q) => (
              <div
                key={q.id}
                className="p-4 hover:bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded bg-[#F0F7FF] px-2 py-0.5 font-semibold text-[#174A85] border border-[#BFDBFE]">
                      {q.courseTitle}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                      Module {q.moduleNumber}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                      {q.difficulty} · {q.marks} Marks
                    </span>
                    {!q.isActive && (
                      <span className="rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                        Inactive
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#0B1F3A]">
                    {q.questionText}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {q.options.map((opt, idx) => (
                      <div
                        key={idx}
                        className={`rounded border px-2.5 py-1.5 ${
                          idx === q.correctOptionIndex
                            ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900'
                            : 'border-[#E2E8F0] bg-white text-[#475569]'
                        }`}
                      >
                        <span className="font-mono mr-1.5">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        {opt}
                      </div>
                    ))}
                  </div>
                  {q.explanation && (
                    <p className="text-xs text-[#64748B]">
                      <span className="font-semibold text-[#475569]">
                        Explanation:
                      </span>{' '}
                      {q.explanation}
                    </p>
                  )}
                </div>
                {canManageAssessments && (
                  <button
                    type="button"
                    onClick={() => void handleToggleQuestionActive(q)}
                    className="shrink-0 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    {q.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                )}
              </div>
            ))}
            {questions.length === 0 && (
              <p className="p-8 text-center text-xs text-[#64748B]">
                No questions found matching your filters.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: STUDENT RESULTS */}
      {activeTab === 'results' && (
        <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
            <h3 className="text-sm font-bold text-[#0B1F3A]">
              Student Examination Results & Auto-Graded Attempts
            </h3>
            <p className="text-xs text-[#64748B]">
              All attempts are graded server-side and recorded in IST.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Assessment</th>
                  <th className="px-4 py-3 font-semibold">Attempt #</th>
                  <th className="px-4 py-3 font-semibold">Score</th>
                  <th className="px-4 py-3 font-semibold">Result</th>
                  <th className="px-4 py-3 font-semibold">Submitted (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {results.map((r) => (
                  <tr key={r.attemptId} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0B1F3A]">
                        {r.studentName}
                      </p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {r.studentCode}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0B1F3A]">
                        {r.assessmentTitle}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {r.courseTitle}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#0B1F3A]">
                      #{r.attemptNumber}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#0B1F3A]">
                      {r.scoreObtained} / {r.maxScore} (
                      {r.percentage.toFixed(1)}%)
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                          r.passed
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {r.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#475569]">
                      {r.submittedAt
                        ? formatDateTime(r.submittedAt)
                        : 'In Progress'}
                    </td>
                  </tr>
                ))}
                {results.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-xs text-[#64748B]"
                    >
                      No student examination attempts recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: BULK WORKSHOP CERTIFICATES (EXCEL / CSV) */}
      {activeTab === 'workshops' && (
        <BulkWorkshopCertificatesPanel canManage={canManageCertificates} />
      )}

      {/* ADD QUESTION MODAL */}
      {questionModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add MCQ Question"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4 overflow-y-auto"
        >
          <form
            onSubmit={(e) => void handleCreateQuestion(e)}
            className="w-full max-w-2xl rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Add MCQ to Question Bank
              </h3>
              <button
                type="button"
                onClick={() => setQuestionModalOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Course
                </label>
                <select
                  required
                  value={qCourseId}
                  onChange={(e) => setQCourseId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Module #
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={qModuleNumber}
                  onChange={(e) => setQModuleNumber(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Question Text
              </label>
              <textarea
                required
                minLength={5}
                rows={2}
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                placeholder="Enter the official examination question…"
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Option A', value: qOpt0, set: setQOpt0 },
                { label: 'Option B', value: qOpt1, set: setQOpt1 },
                { label: 'Option C', value: qOpt2, set: setQOpt2 },
                { label: 'Option D', value: qOpt3, set: setQOpt3 },
              ].map((opt, idx) => (
                <div key={idx}>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {opt.label}
                  </label>
                  <input
                    type="text"
                    required
                    value={opt.value}
                    onChange={(e) => opt.set(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Correct Answer
                </label>
                <select
                  value={qCorrectIdx}
                  onChange={(e) => setQCorrectIdx(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  <option value={0}>Option A</option>
                  <option value={1}>Option B</option>
                  <option value={2}>Option C</option>
                  <option value={3}>Option D</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Marks
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={qMarks}
                  onChange={(e) => setQMarks(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Difficulty
                </label>
                <select
                  value={qDifficulty}
                  onChange={(e) =>
                    setQDifficulty(e.target.value as ExamDifficulty)
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  <option value="EASY">EASY</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HARD">HARD</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Answer Explanation (Shown only after submission)
              </label>
              <input
                type="text"
                value={qExplanation}
                onChange={(e) => setQExplanation(e.target.value)}
                placeholder="Brief concept note for post-exam scorecard…"
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setQuestionModalOpen(false)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#174A85] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Saving…' : 'Save Question'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SCHEDULE ASSESSMENT MODAL */}
      {assessmentModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Schedule Online Assessment"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4 overflow-y-auto"
        >
          <form
            onSubmit={(e) => void handleCreateAssessment(e)}
            className="w-full max-w-xl rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Schedule Online Assessment
              </h3>
              <button
                type="button"
                onClick={() => setAssessmentModalOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Course
                </label>
                <select
                  required
                  value={aCourseId}
                  onChange={(e) => setACourseId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Assessment Title
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={aTitle}
                  onChange={(e) => setATitle(e.target.value)}
                  placeholder="e.g., Module 2 GST & Voucher Practical MCQ"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Assessment Type
                  </label>
                  <select
                    value={aType}
                    onChange={(e) => setAType(e.target.value as AssessmentType)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                  >
                    <option value="MODULE_MCQ">Module MCQ</option>
                    <option value="FINAL_EXAM">Final Certification Exam</option>
                  </select>
                </div>
                {aType === 'MODULE_MCQ' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Module Number (optional)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={aModuleNumber}
                      onChange={(e) => setAModuleNumber(e.target.value)}
                      placeholder="1"
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    required
                    value={aDuration}
                    onChange={(e) => setADuration(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Pass % (&ge;33)
                  </label>
                  <input
                    type="number"
                    min={33}
                    max={100}
                    required
                    value={aPassingPct}
                    onChange={(e) => setAPassingPct(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Max Attempts
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={aMaxAttempts}
                    onChange={(e) => setAMaxAttempts(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Questions
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={aQuestionCount}
                    onChange={(e) => setAQuestionCount(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={aPublished}
                  onChange={(e) => setAPublished(e.target.checked)}
                />
                Publish immediately to enrolled students
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setAssessmentModalOpen(false)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Creating…' : 'Create Assessment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OWNER FEE OVERRIDE MODAL */}
      {overrideCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Owner Fee Clearance Override"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleIssueCertificate(
                overrideCandidate,
                true,
                overrideReason.trim()
              );
            }}
            className="w-full max-w-lg rounded-xl border border-amber-300 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                OWNER Fee Clearance Override
              </h3>
              <button
                type="button"
                onClick={() => setOverrideCandidate(null)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              <strong className="text-[#0B1F3A]">
                {overrideCandidate.studentName}
              </strong>{' '}
              ({overrideCandidate.studentCode}) has passed all mandatory exams (
              {overrideCandidate.aggregatePercentage.toFixed(1)}%, Grade{' '}
              {overrideCandidate.computedGrade}) but still has{' '}
              <strong className="text-rose-700">
                ₹{overrideCandidate.balanceDueInr.toLocaleString('en-IN')}
              </strong>{' '}
              unpaid dues. Provide an explicit audit reason to authorize
              certificate issuance under OWNER privilege.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Mandatory Audit Reason (min 8 characters)
              </label>
              <textarea
                required
                minLength={8}
                rows={3}
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="e.g., Scholarship waiver approved by Director; final balance adjusted offline."
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setOverrideCandidate(null)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || overrideReason.trim().length < 8}
                className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#174A85] disabled:opacity-60 cursor-pointer"
              >
                Authorize & Issue Certificate
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REVOKE CERTIFICATE MODAL */}
      {revokeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Revoke Official Certificate"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmRevoke(e)}
            className="w-full max-w-lg rounded-xl border border-rose-300 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-rose-900">
                Revoke Certificate {revokeTarget.certificateNumber}
              </h3>
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Revoking{' '}
              <strong className="font-mono text-[#0B1F3A]">
                {revokeTarget.certificateNumber}
              </strong>{' '}
              for <strong>{revokeTarget.studentName}</strong> will immediately
              mark it as <strong className="text-rose-700">REVOKED</strong> on
              the public <span className="font-mono">/verify</span> portal and
              log a permanent audit entry.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Controlled Revocation Reason (min 8 characters)
              </label>
              <textarea
                required
                minLength={8}
                rows={3}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="State the official reason for revoking this certificate…"
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || revokeReason.trim().length < 8}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-60 cursor-pointer"
              >
                Confirm Revocation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CORRECT & REISSUE CERTIFICATE MODAL */}
      {correctTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Correct and Reissue Official Certificate"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmCorrection(e)}
            className="w-full max-w-lg rounded-xl border border-amber-300 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Correct &amp; Reissue Certificate{' '}
                  {correctTarget.certificateNumber}
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Original certificate will be marked REVOKED and replaced by a
                  new QR-verified certificate number.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close certificate correction modal"
                onClick={() => setCorrectTarget(null)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cert-correct-name"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Corrected Student Name
                </label>
                <input
                  id="cert-correct-name"
                  type="text"
                  required
                  value={correctStudentName}
                  onChange={(e) => setCorrectStudentName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
                />
              </div>
              <div>
                <label
                  htmlFor="cert-correct-pct"
                  className="block text-xs font-semibold text-[#334155] mb-1"
                >
                  Corrected Percentage (33–100)
                </label>
                <input
                  id="cert-correct-pct"
                  type="number"
                  min={33}
                  max={100}
                  step="0.1"
                  value={correctPercentage}
                  onChange={(e) => setCorrectPercentage(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs tabular-nums text-[#0B1F3A]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cert-correct-reason"
                className="block text-xs font-semibold text-[#334155] mb-1"
              >
                Official Correction Reason (min 8 characters)
              </label>
              <textarea
                id="cert-correct-reason"
                required
                minLength={8}
                rows={3}
                value={correctReason}
                onChange={(e) => setCorrectReason(e.target.value)}
                placeholder="e.g. Spelling correction in learner's full name per verified admission register"
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0B1F3A]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setCorrectTarget(null)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || correctReason.trim().length < 8}
                className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#174A85] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Reissuing…' : 'Confirm Correction & Reissue'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CERTIFICATE & MARKSHEET PREVIEW MODAL */}
      {previewCert && (
        <CertificatePreviewModal
          certificate={previewCert.cert}
          initialDocumentTab={previewCert.tab}
          onClose={() => setPreviewCert(null)}
        />
      )}

      {/* BULK IMPORT MCQ EXCEL / CSV MODAL */}
      {bulkImportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bulk Import MCQs from Excel or CSV"
          data-testid="bulk-import-mcq-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4 overflow-y-auto"
        >
          <div className="w-full max-w-3xl rounded-xl border border-[#CBD5E1] bg-white p-6 shadow-xl space-y-5 my-auto">
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A] flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  Bulk Import MCQ Questions (Excel / CSV)
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Upload a .xlsx, .xls, or .csv sheet (up to 500 questions per batch, max 2 MB). Map courses using course_code (e.g. EE-MASTER-01) or slug.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close bulk import modal"
                onClick={() => setBulkImportOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Step 1: Sample Templates */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#0B1F3A]">
                  1. Download Sample Template
                </p>
                <p className="text-[11px] text-[#64748B] font-mono">
                  Columns: course_code, module_number, question_text, option_a, option_b, option_c, option_d, correct_option (A–D or 0–3), marks, difficulty, explanation
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadSampleQuestionsTemplate('xlsx')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Sample Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => downloadSampleQuestionsTemplate('csv')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Sample CSV (.csv)
                </button>
              </div>
            </div>

            {/* Step 2: Upload Excel / CSV */}
            <div className="space-y-2">
              <label
                htmlFor="bulk-mcq-file-input"
                className="block text-xs font-bold text-[#0B1F3A]"
              >
                2. Select Excel (.xlsx / .xls) or CSV (.csv) File
              </label>
              <label
                htmlFor="bulk-mcq-file-input"
                className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-6 text-center hover:border-[#174A85] cursor-pointer"
              >
                <Upload className="h-6 w-6 text-[#174A85]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#0B1F3A]">
                  {bulkFileName
                    ? `Selected: ${bulkFileName}`
                    : 'Click to browse your .xlsx, .xls, or .csv MCQ file'}
                </span>
                <span className="text-[11px] text-[#64748B]">
                  All rows are validated strictly before inserting into Question Bank.
                </span>
                <input
                  id="bulk-mcq-file-input"
                  data-testid="bulk-mcq-file-input"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => void handleBulkFileChange(e)}
                  className="sr-only"
                />
              </label>
            </div>

            {bulkParseError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{bulkParseError}</span>
              </div>
            )}

            {/* Step 3: Parse Validation Summary */}
            {bulkParsed && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <p className="text-[#64748B] font-semibold">Total Rows Read</p>
                    <p className="mt-1 text-lg font-bold text-[#0B1F3A]">
                      {bulkParsed.totalRows}
                    </p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-emerald-800 font-semibold">Valid Ready</p>
                    <p className="mt-1 text-lg font-bold text-emerald-900">
                      {bulkParsed.validRows.length}
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-amber-900 font-semibold">Invalid / Skipped</p>
                    <p className="mt-1 text-lg font-bold text-amber-900">
                      {bulkParsed.errors.length}
                    </p>
                  </div>
                </div>

                {bulkParsed.validRows.length > 0 && (
                  <div className="rounded-lg border border-[#E2E8F0] overflow-hidden">
                    <div className="bg-[#F8FAFC] px-3 py-2 border-b border-[#E2E8F0] text-[11px] font-bold text-[#334155]">
                      Preview of Valid Rows ({Math.min(5, bulkParsed.validRows.length)} of {bulkParsed.validRows.length})
                    </div>
                    <div className="max-h-40 overflow-y-auto divide-y divide-[#E2E8F0] text-xs">
                      {bulkParsed.validRows.slice(0, 5).map((r) => (
                        <div key={r.rowNumber} className="px-3 py-2 flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-[#0B1F3A]">
                              Row {r.rowNumber} · {r.courseRef} · Mod {r.moduleNumber}
                            </p>
                            <p className="text-[#475569] line-clamp-1">{r.questionText}</p>
                          </div>
                          <span className="shrink-0 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                            Ans: {String.fromCharCode(65 + r.correctOptionIndex)} · {r.marks}m
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {bulkParsed.errors.length > 0 && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50/70 overflow-hidden">
                    <div className="px-3 py-2 border-b border-rose-200 text-[11px] font-bold text-rose-900">
                      Row Validation Errors ({bulkParsed.errors.length})
                    </div>
                    <div className="max-h-32 overflow-y-auto divide-y divide-rose-200 text-xs text-rose-800">
                      {bulkParsed.errors.map((err) => (
                        <div key={`${err.rowNumber}-${err.message}`} className="px-3 py-1.5">
                          <span className="font-mono font-semibold">Row {err.rowNumber}:</span>{' '}
                          {err.message}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Server Import Result Breakdown */}
            {bulkResult && (
              <div
                data-testid="bulk-import-result-banner"
                className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs space-y-1.5"
              >
                <p className="font-bold text-emerald-900">
                  Import Summary: {bulkResult.importedCount} imported · {bulkResult.skippedCount} skipped by server.
                </p>
                {bulkResult.errors.length > 0 && (
                  <ul className="list-disc pl-4 text-rose-800 space-y-0.5">
                    {bulkResult.errors.map((srvErr) => (
                      <li key={`${srvErr.rowNumber}-${srvErr.message}`}>
                        Row {srvErr.rowNumber}: {srvErr.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setBulkImportOpen(false)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer"
              >
                {bulkResult ? 'Done & Close' : 'Cancel'}
              </button>
              {!bulkResult && (
                <button
                  type="button"
                  disabled={
                    submitting || !bulkParsed || bulkParsed.validRows.length === 0
                  }
                  onClick={() => void handleConfirmBulkImport()}
                  data-testid="confirm-bulk-import-button"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {submitting
                    ? 'Importing MCQs…'
                    : `Import ${bulkParsed?.validRows.length ?? 0} Valid Questions`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

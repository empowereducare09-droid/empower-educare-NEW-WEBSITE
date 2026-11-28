import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Lock,
  PlayCircle,
  Printer,
  Receipt,
  RefreshCw,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type {
  CertificateDetailDto,
  CertificateEligibilityCandidateDto,
  StartedStudentExamAttemptDto,
  StudentDashboardSummaryDto,
  StudentExamListItemDto,
  SubmittedStudentExamResultDto,
} from '../../admin/types';
import { formatDateTime } from '../../admin/utils/formatDateTime';
import {
  StudentPortalApiError,
  studentPortalService,
} from '../../services/studentPortalService';
import {
  exportOfficialCertificatePdf,
  exportOfficialMarksheetPdf,
} from '../../utils/pdfExport';
import { CertificatePreviewModal } from '../certificates/CertificatePreviewModal';

export interface StudentExamsAndCertificatesPanelProps {
  readonly mode: 'exams' | 'certificates';
  readonly navigate: (path: string) => void;
  readonly dashboard?: StudentDashboardSummaryDto | null;
  readonly focusCourseId?: string | null;
  readonly onClearFocusCourse?: () => void;
  readonly onOpenCourse?: (
    courseId: string,
    lessonId?: string | null,
    initialTab?: 'lesson' | 'materials' | 'assignments' | 'ai_assistant'
  ) => void;
  readonly onOpenExamsTab?: (courseId?: string) => void;
  readonly onOpenFeesTab?: () => void;
  readonly onOpenAccountTab?: () => void;
  readonly onOpenDashboardTab?: () => void;
}

interface EligibilityChecklistItem {
  readonly key:
    | 'enrolment_validity'
    | 'lessons'
    | 'assignments'
    | 'mcq_assessment'
    | 'attendance'
    | 'fees';
  readonly label: string;
  readonly completed: boolean;
  readonly statusLabel: 'Completed' | 'Pending';
  readonly detail: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function StudentExamsAndCertificatesPanel({
  mode,
  navigate,
  dashboard,
  focusCourseId,
  onClearFocusCourse,
  onOpenCourse,
  onOpenExamsTab,
  onOpenFeesTab,
  onOpenAccountTab,
  onOpenDashboardTab,
}: StudentExamsAndCertificatesPanelProps) {
  const [exams, setExams] = useState<readonly StudentExamListItemDto[]>([]);
  const [certificates, setCertificates] = useState<
    readonly CertificateDetailDto[]
  >([]);
  const [eligibility, setEligibility] = useState<
    readonly CertificateEligibilityCandidateDto[]
  >([]);
  const [fallbackDashboard, setFallbackDashboard] =
    useState<StudentDashboardSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active Exam Runner State
  const [activeAttempt, setActiveAttempt] =
    useState<StartedStudentExamAttemptDto | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [startingExamId, setStartingExamId] = useState<string | null>(null);
  const [scorecard, setScorecard] =
    useState<SubmittedStudentExamResultDto | null>(null);

  // Certificate Preview Modal
  const [previewCert, setPreviewCert] = useState<{
    cert: CertificateDetailDto;
    tab: 'certificate' | 'marksheet';
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'exams') {
        const res = await studentPortalService.listExams();
        setExams(res.exams);
      } else {
        const [certRes, eligRes, dashRes] = await Promise.all([
          studentPortalService.listCertificates(),
          studentPortalService.listCertificateEligibility(),
          dashboard === undefined
            ? studentPortalService.getDashboard().catch(() => null)
            : Promise.resolve(null),
        ]);
        setCertificates(certRes.certificates);
        setEligibility(eligRes.eligibility);
        if (dashRes?.dashboard) {
          setFallbackDashboard(dashRes.dashboard);
        }
      }
    } catch (err) {
      setError(
        err instanceof StudentPortalApiError
          ? err.message
          : 'Unable to load records right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [mode, dashboard]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmitAttempt = useCallback(
    async (attempt: StartedStudentExamAttemptDto, currentAnswers: Record<string, number>) => {
      setSubmitting(true);
      setError(null);
      try {
        const { result } = await studentPortalService.submitExamAttempt(
          attempt.assessmentId,
          {
            attemptId: attempt.attemptId,
            answers: currentAnswers,
          }
        );
        setActiveAttempt(null);
        setScorecard(result);
        await loadData();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to submit exam attempt.'
        );
      } finally {
        setSubmitting(false);
      }
    },
    [loadData]
  );

  // Live countdown timer while taking exam
  useEffect(() => {
    if (!activeAttempt) return;
    const expiryMs = new Date(activeAttempt.expiresAt).getTime();
    const updateRemaining = () => {
      const diff = Math.max(0, Math.ceil((expiryMs - Date.now()) / 1000));
      setSecondsLeft(diff);
      return diff;
    };
    updateRemaining();
    const interval = window.setInterval(() => {
      const rem = updateRemaining();
      if (rem <= 0) {
        window.clearInterval(interval);
        void handleSubmitAttempt(activeAttempt, answers);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeAttempt, answers, handleSubmitAttempt]);

  const handleStartExam = async (exam: StudentExamListItemDto) => {
    setStartingExamId(exam.assessmentId);
    setError(null);
    setScorecard(null);
    try {
      const { attempt } = await studentPortalService.startExamAttempt(
        exam.assessmentId,
        { enrollmentId: exam.enrollmentId }
      );
      setActiveAttempt(attempt);
      setAnswers({});
      setCurrentIndex(0);
      const expiryMs = new Date(attempt.expiresAt).getTime();
      setSecondsLeft(Math.max(0, Math.ceil((expiryMs - Date.now()) / 1000)));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to start examination.'
      );
    } finally {
      setStartingExamId(null);
    }
  };

  if (mode === 'exams') {
    // 1. Active Timed MCQ Exam Runner
    if (activeAttempt) {
      const currentQ = activeAttempt.questions[currentIndex];
      const answeredCount = Object.keys(answers).length;
      const isUrgent = secondsLeft > 0 && secondsLeft <= 120;

      return (
        <div className="rounded-xl border border-[#CBD5E1] bg-white shadow-sm overflow-hidden">
          <div className="bg-[#0B1F3A] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3 border-b-4 border-[#F97316]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FDBA74]">
                {activeAttempt.courseTitle} · Attempt #{activeAttempt.attemptNumber}
              </p>
              <h3 className="text-base sm:text-lg font-bold">
                {activeAttempt.assessmentTitle}
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-bold ${
                  isUrgent
                    ? 'bg-rose-600 text-white'
                    : 'bg-white/10 text-[#FDBA74] border border-white/20'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                {formatCountdown(secondsLeft)}
              </div>
              <span className="text-xs text-slate-200">
                {answeredCount}/{activeAttempt.questions.length} Answered
              </span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mx-5 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
            >
              {error}
            </div>
          )}

          <div className="p-5 sm:p-6 space-y-5">
            {/* Question Navigator */}
            <div className="flex flex-wrap items-center gap-1.5">
              {activeAttempt.questions.map((q, idx) => {
                const answered = answers[q.id] !== undefined;
                const active = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-8 w-8 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0B1F3A] text-white ring-2 ring-[#F97316]'
                        : answered
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                          : 'bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {currentQ && (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                  <span className="font-semibold text-[#174A85]">
                    Question {currentIndex + 1} of{' '}
                    {activeAttempt.questions.length}
                  </span>
                  <span className="font-semibold">
                    {currentQ.marks} Marks · {currentQ.difficulty}
                  </span>
                </div>

                <p className="text-base font-bold text-[#0B1F3A] leading-snug">
                  {currentQ.questionText}
                </p>

                <div className="space-y-2.5">
                  {currentQ.options.map((opt, optIdx) => {
                    const selected = answers[currentQ.id] === optIdx;
                    return (
                      <label
                        key={optIdx}
                        className={`flex items-start gap-3 rounded-lg border p-3.5 text-sm cursor-pointer transition-colors ${
                          selected
                            ? 'border-[#174A85] bg-[#F0F7FF] font-semibold text-[#0B1F3A]'
                            : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${currentQ.id}`}
                          checked={selected}
                          onChange={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [currentQ.id]: optIdx,
                            }))
                          }
                          className="mt-0.5"
                        />
                        <span>
                          <span className="font-mono font-bold mr-2 text-[#174A85]">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          {opt}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentIndex >= activeAttempt.questions.length - 1}
                  onClick={() =>
                    setCurrentIndex((i) =>
                      Math.min(activeAttempt.questions.length - 1, i + 1)
                    )
                  }
                  className="rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                >
                  Next Question
                </button>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitAttempt(activeAttempt, answers)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#F97316] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {submitting ? 'Grading Server-Side…' : 'Submit Exam for Grading'}
              </button>
            </div>
          </div>
        </div>
      );
    }

    // 2. Instant Auto-Graded Scorecard View
    return (
      <div className="space-y-5">
        {scorecard && (
          <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden shadow-xs">
            <div
              className={`px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3 ${
                scorecard.passed
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-rose-50 border-rose-200'
              }`}
            >
              <div className="flex items-center gap-3">
                {scorecard.passed ? (
                  <CheckCircle2 className="h-7 w-7 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="h-7 w-7 text-rose-600 shrink-0" />
                )}
                <div>
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    {scorecard.assessmentTitle} — Instant Scorecard
                  </h3>
                  <p className="text-xs text-[#475569]">
                    Attempt #{scorecard.attemptNumber} · Submitted{' '}
                    {formatDateTime(scorecard.submittedAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md px-3 py-1 text-xs font-bold ${
                    scorecard.passed
                      ? 'bg-emerald-700 text-white'
                      : 'bg-rose-700 text-white'
                  }`}
                >
                  {scorecard.passed
                    ? `PASS · Grade ${scorecard.grade}`
                    : 'BELOW 33% THRESHOLD'}
                </span>
                <button
                  type="button"
                  onClick={() => setScorecard(null)}
                  className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1F3A] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">
                    Marks Obtained
                  </p>
                  <p className="text-lg font-bold text-[#0B1F3A]">
                    {scorecard.scoreObtained} / {scorecard.maxScore}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">
                    Percentage
                  </p>
                  <p className="text-lg font-bold text-[#174A85]">
                    {scorecard.percentage.toFixed(2)}%
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">
                    Passing Criteria
                  </p>
                  <p className="text-lg font-bold text-[#0B1F3A]">
                    &ge; {scorecard.passingPercentage}%
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">
                    Grade
                  </p>
                  <p className="text-lg font-bold text-emerald-700">
                    {scorecard.grade}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  Question-by-Question Review
                </h4>
                {scorecard.questionBreakdown.map((item, idx) => (
                  <div
                    key={item.questionId}
                    className={`rounded-lg border p-3.5 text-xs space-y-1.5 ${
                      item.isCorrect
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-rose-200 bg-rose-50/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[#0B1F3A]">
                        Q{idx + 1}. {item.questionText}
                      </p>
                      <span
                        className={`shrink-0 font-mono font-bold ${
                          item.isCorrect ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {item.marksAwarded}/{item.maxMarks}
                      </span>
                    </div>
                    <p className="text-[#475569]">
                      Your Answer:{' '}
                      <strong className="text-[#0B1F3A]">
                        {item.selectedOptionIndex !== null
                          ? item.options[item.selectedOptionIndex]
                          : 'Unanswered'}
                      </strong>{' '}
                      · Correct Answer:{' '}
                      <strong className="text-emerald-800">
                        {item.options[item.correctOptionIndex]}
                      </strong>
                    </p>
                    {item.explanation && (
                      <p className="text-[#64748B]">{item.explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Exam List */}
        <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#0B1F3A] flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#F97316]" />
                Online Exams & Results
              </h3>
              <p className="text-xs text-[#64748B]">
                Pass every mandatory stage with &ge;33% to unlock official
                QR-verifiable course certification.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mx-5 mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {focusCourseId && (() => {
            const matchedExams = exams.filter(
              (ex) => ex.courseId === focusCourseId
            );
            const focusedCourseTitle =
              matchedExams[0]?.courseTitle ??
              (dashboard ?? fallbackDashboard)?.enrolledCourses.find(
                (c) => c.courseId === focusCourseId
              )?.courseTitle ??
              'Selected Course';
            return (
              <div className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-[#F0F7FF] px-4 py-2.5 text-xs text-[#0B1F3A]">
                <span>
                  Showing MCQ assessments for{' '}
                  <strong className="text-[#174A85]">
                    {focusedCourseTitle}
                  </strong>
                  .
                </span>
                {onClearFocusCourse && (
                  <button
                    type="button"
                    onClick={onClearFocusCourse}
                    className="font-semibold text-[#174A85] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Show All Courses
                  </button>
                )}
              </div>
            );
          })()}

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {(focusCourseId
              ? exams.filter((ex) => ex.courseId === focusCourseId)
              : exams
            ).map((exam) => {
              const isLocked = Boolean(exam.isLocked);
              return (
              <div
                key={exam.assessmentId}
                data-testid={`student-exam-card-${exam.assessmentId}`}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
                  isLocked
                    ? 'border-amber-200 bg-amber-50/40'
                    : 'border-[#E2E8F0] bg-[#F8FAFC]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-[#F0F7FF] border border-[#BFDBFE] px-2 py-0.5 text-[11px] font-semibold text-[#174A85]">
                      {exam.courseTitle}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-bold inline-flex items-center gap-1 ${
                        isLocked
                          ? 'bg-slate-200 text-slate-800 border border-slate-300'
                          : exam.passed
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {isLocked ? (
                        <>
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Locked
                        </>
                      ) : exam.passed ? (
                        `Passed (${exam.bestPercentage?.toFixed(1)}%)`
                      ) : (
                        'Pending Pass'
                      )}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-[#0B1F3A]">
                    {exam.title}
                  </h4>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#64748B]" />
                      {exam.durationMinutes} min
                    </span>
                    <span>{exam.questionCount} Randomized MCQs</span>
                    <span>Pass &ge;{exam.passingPercentage}%</span>
                    <span>
                      Attempts: {exam.attemptsUsed}/{exam.maxAttempts}
                    </span>
                  </div>
                  {isLocked && exam.lockReason && (
                    <div
                      data-testid="exam-lock-reason"
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 flex items-start gap-1.5"
                    >
                      <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-700" />
                      <span>{exam.lockReason}</span>
                    </div>
                  )}
                  {exam.attempts.length > 0 && (
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        Attempt &amp; Result History ({exam.attempts.length})
                      </p>
                      <div className="space-y-1">
                        {exam.attempts.map((att) => (
                          <div
                            key={att.attemptId}
                            className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums"
                          >
                            <span className="font-medium text-[#0B1F3A]">
                              Attempt #{att.attemptNumber}
                              {att.submittedAt
                                ? ` · ${formatDateTime(att.submittedAt)}`
                                : ' · In Progress'}
                            </span>
                            <span
                              className={`font-mono font-semibold ${
                                att.passed
                                  ? 'text-emerald-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {att.scoreObtained}/{att.maxScore} (
                              {att.percentage.toFixed(1)}%){' '}
                              {att.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0]">
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    {isLocked
                      ? 'Complete prerequisite module stages'
                      : exam.attemptsRemaining > 0
                        ? `${exam.attemptsRemaining} attempt(s) remaining`
                        : 'Max attempts reached'}
                  </span>
                  <button
                    type="button"
                    disabled={
                      isLocked ||
                      exam.attemptsRemaining <= 0 ||
                      startingExamId === exam.assessmentId
                    }
                    onClick={() => void handleStartExam(exam)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold disabled:opacity-50 ${
                      isLocked
                        ? 'bg-slate-600 text-white cursor-not-allowed'
                        : 'bg-[#0B1F3A] text-white hover:bg-[#174A85] cursor-pointer'
                    }`}
                  >
                    {isLocked ? (
                      <>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Locked
                      </>
                    ) : (
                      <>
                        <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        {startingExamId === exam.assessmentId
                          ? 'Preparing…'
                          : exam.attemptsUsed > 0
                            ? 'Retake Exam'
                            : 'Start Exam'}
                      </>
                    )}
                  </button>
                </div>
              </div>
              );
            })}
            {!loading && exams.length === 0 && (
              <p className="col-span-full py-8 text-center text-xs text-[#64748B]">
                No published online examinations are scheduled for your active
                courses yet.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // MODE === 'certificates'
  const effectiveDashboard = dashboard ?? fallbackDashboard;

  const buildChecklistItems = (
    cand: CertificateEligibilityCandidateDto
  ): readonly EligibilityChecklistItem[] => {
    const courseCard = effectiveDashboard?.enrolledCourses.find(
      (c) =>
        c.enrollmentId === cand.enrollmentId ||
        c.enrollmentCode === cand.enrollmentCode ||
        c.courseId === cand.courseId
    );

    const openCourseTarget = (
      lessonId?: string | null,
      tab: 'lesson' | 'assignments' = 'lesson'
    ) => {
      const targetCourseId = courseCard?.courseId ?? cand.courseId;
      if (onOpenCourse) {
        onOpenCourse(targetCourseId, lessonId ?? null, tab);
      } else {
        navigate(`/student/courses/${encodeURIComponent(targetCourseId)}`);
      }
    };

    // 1. Active Enrolment & Access Validity
    const isAccessExpired = Boolean(
      courseCard?.accessValidUntil &&
        new Date(courseCard.accessValidUntil).getTime() < Date.now()
    );
    const enrolmentValid = courseCard
      ? courseCard.digitalAccessStatus === 'ACTIVE' &&
        courseCard.digitalAccessGranted &&
        !isAccessExpired
      : true;
    const enrolmentDetail = courseCard
      ? enrolmentValid
        ? courseCard.accessValidUntil
          ? `Active enrolment · Access valid till ${formatShortDate(courseCard.accessValidUntil)}`
          : 'Active enrolment · Digital access active'
        : isAccessExpired
          ? `Access expired on ${formatShortDate(courseCard.accessValidUntil)} — request renewal`
          : `Digital access ${courseCard.digitalAccessStatus.toLowerCase()} — contact support`
      : 'Active enrolment verified';

    // 2. Lesson / Video Completion
    const totalLessons = courseCard?.totalPublishedLessons ?? 0;
    const completedLessons = courseCard?.completedLessons ?? 0;
    const completionPercent = courseCard?.completionPercent ?? 0;
    const lessonsCompleted =
      totalLessons === 0
        ? true
        : completedLessons >= totalLessons || completionPercent >= 100;
    const lessonsDetail =
      totalLessons > 0
        ? `${completedLessons}/${totalLessons} lessons completed (${completionPercent}%)`
        : 'All published course lessons completed';

    // 3. Approved Assignments
    const pendingAssignments = courseCard?.pendingAssignmentsCount ?? 0;
    const gradedAssignments = courseCard?.gradedAssignmentsCount ?? 0;
    const assignmentsCompleted = pendingAssignments === 0;
    const assignmentsDetail =
      pendingAssignments > 0
        ? `${pendingAssignments} pending assignment${pendingAssignments === 1 ? '' : 's'} · ${gradedAssignments} approved`
        : gradedAssignments > 0
          ? `${gradedAssignments} required assignment${gradedAssignments === 1 ? '' : 's'} approved`
          : 'No pending assignments';

    // 4. Passed MCQ Assessment
    const mcqCompleted = cand.allStagesPassed;
    const mcqDetail =
      cand.requiredAssessmentCount === 0
        ? 'No mandatory MCQ assessment configured yet'
        : mcqCompleted
          ? `${cand.passedAssessmentCount}/${cand.requiredAssessmentCount} passed · Aggregate ${cand.aggregatePercentage.toFixed(1)}% (Grade ${cand.computedGrade})`
          : `${cand.passedAssessmentCount}/${cand.requiredAssessmentCount} passed · Aggregate ${cand.aggregatePercentage.toFixed(1)}% (min. 33% per stage)`;

    // 5. Attendance (where applicable)
    const modeLower = (courseCard?.learningMode ?? '').toLowerCase();
    const attendanceSessions =
      effectiveDashboard?.kpis.totalAttendanceSessions ?? 0;
    const attendedSessions = effectiveDashboard?.kpis.attendedSessions ?? 0;
    const attendancePercent = effectiveDashboard?.kpis.attendancePercent ?? 100;
    const attendanceApplicable =
      Boolean(courseCard) &&
      (modeLower.includes('hybrid') ||
        modeLower.includes('classroom') ||
        (Boolean(courseCard?.batchCode) && attendanceSessions > 0));
    const attendanceCompleted =
      !attendanceApplicable ||
      attendanceSessions === 0 ||
      attendancePercent >= 75;
    const attendanceDetail = !attendanceApplicable
      ? 'Not required for Online Self-Paced mode'
      : attendanceSessions === 0
        ? `Batch ${courseCard?.batchCode ?? ''} attendance sheet pending schedule`
        : `${attendancePercent}% recorded (${attendedSessions}/${attendanceSessions} sessions · min. 75% required)`;

    // 6. Fee / Installment Clearance
    const feesCompleted = cand.feesCleared;
    const feesDetail = feesCompleted
      ? 'All course fees & installments cleared (₹0 due)'
      : `Balance due: ₹${cand.balanceDueInr.toLocaleString('en-IN')} — settle dues to unlock certificate`;

    return [
      {
        key: 'enrolment_validity',
        label: 'Active Enrolment & Access Validity',
        completed: enrolmentValid,
        statusLabel: enrolmentValid ? 'Completed' : 'Pending',
        detail: enrolmentDetail,
        actionLabel: enrolmentValid ? undefined : 'Check Access & Support',
        onAction: enrolmentValid
          ? undefined
          : () => {
              if (onOpenAccountTab) onOpenAccountTab();
              else navigate('/student');
            },
      },
      {
        key: 'lessons',
        label: 'Lesson / Video Completion',
        completed: lessonsCompleted,
        statusLabel: lessonsCompleted ? 'Completed' : 'Pending',
        detail: lessonsDetail,
        actionLabel: lessonsCompleted ? undefined : 'Continue Lesson',
        onAction: lessonsCompleted
          ? undefined
          : () =>
              openCourseTarget(courseCard?.nextLesson?.lessonId ?? null, 'lesson'),
      },
      {
        key: 'assignments',
        label: 'Approved Assignments',
        completed: assignmentsCompleted,
        statusLabel: assignmentsCompleted ? 'Completed' : 'Pending',
        detail: assignmentsDetail,
        actionLabel: assignmentsCompleted ? undefined : 'Go to Assignments',
        onAction: assignmentsCompleted
          ? undefined
          : () => openCourseTarget(null, 'assignments'),
      },
      {
        key: 'mcq_assessment',
        label: 'Passed MCQ Assessment',
        completed: mcqCompleted,
        statusLabel: mcqCompleted ? 'Completed' : 'Pending',
        detail: mcqDetail,
        actionLabel: mcqCompleted ? undefined : 'Take MCQ Exam',
        onAction: mcqCompleted
          ? undefined
          : () => {
              if (onOpenExamsTab) onOpenExamsTab(cand.courseId);
              else navigate('/student');
            },
      },
      {
        key: 'attendance',
        label: 'Attendance (Where Applicable)',
        completed: attendanceCompleted,
        statusLabel: attendanceCompleted ? 'Completed' : 'Pending',
        detail: attendanceDetail,
        actionLabel: attendanceCompleted ? undefined : 'View Attendance',
        onAction: attendanceCompleted
          ? undefined
          : () => {
              if (onOpenDashboardTab) onOpenDashboardTab();
              else navigate('/student');
            },
      },
      {
        key: 'fees',
        label: 'Fee / Installment Clearance',
        completed: feesCompleted,
        statusLabel: feesCompleted ? 'Completed' : 'Pending',
        detail: feesDetail,
        actionLabel: feesCompleted ? undefined : 'Pay Fee / View Receipt',
        onAction: feesCompleted
          ? undefined
          : () => {
              if (onOpenFeesTab) onOpenFeesTab();
              else navigate('/student');
            },
      },
    ];
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden">
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0B1F3A] flex items-center gap-2">
              <Award className="h-4 w-4 text-[#F97316]" />
              My Official Certificates &amp; Marksheets
            </h3>
            <p className="text-xs text-[#64748B]">
              Institutional credentials issued by Empower Educare India Pvt.
              Ltd. (ISO 9001:2015 Certified · IAF · MCA · MSME) with public QR
              verification and statement of marks.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => navigate('/verify')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#F0F7FF] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Public Verification Portal
            </button>
          </div>
        </div>

        {/* Certificate Eligibility Checklist per Enrolled Course */}
        {eligibility.length > 0 && (
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#0B1F3A]">
                  Certificate Eligibility Checklist ({eligibility.length} Course
                  {eligibility.length === 1 ? '' : 's'})
                </h4>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Track every requirement live and jump directly to any pending
                  step. Official credentials require &ge;33% in all mandatory
                  assessments and fee clearance.
                </p>
              </div>
              <span className="text-xs font-medium text-[#475569]">
                Institutional Credential Tracking · Empower Educare India Pvt. Ltd.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {eligibility.map((cand) => {
                const checklist = buildChecklistItems(cand);
                const completedCount = checklist.filter(
                  (item) => item.completed
                ).length;
                const progressPct = Math.round(
                  (completedCount / checklist.length) * 100
                );
                const allCriteriaMet = completedCount === checklist.length;
                const matchedCert =
                  certificates.find(
                    (c) =>
                      c.enrollmentId === cand.enrollmentId &&
                      c.status === 'VALID'
                  ) ??
                  (cand.existingValidCertificateNumber
                    ? certificates.find(
                        (c) =>
                          c.certificateNumber ===
                          cand.existingValidCertificateNumber
                      )
                    : undefined);

                return (
                  <section
                    key={cand.enrollmentId}
                    data-testid={`eligibility-card-${cand.enrollmentCode}`}
                    aria-label={`Certificate eligibility for ${cand.courseTitle}`}
                    className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      {/* Card Header */}
                      <div className="px-4 py-3.5 border-b border-[#E2E8F0] space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h5 className="text-sm font-bold text-[#0B1F3A]">
                              {cand.courseTitle}
                            </h5>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B] tabular-nums">
                              <span className="font-mono text-[11px]">
                                {cand.enrollmentCode}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {completedCount} of {checklist.length}{' '}
                                requirements completed
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 text-xs font-bold shrink-0">
                            {matchedCert ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <CheckCircle2
                                  className="h-4 w-4 shrink-0"
                                  aria-hidden="true"
                                />
                                Certificate Issued
                              </span>
                            ) : allCriteriaMet &&
                              cand.isEligibleWithoutOverride ? (
                              <span className="inline-flex items-center gap-1 text-[#174A85]">
                                <Award
                                  className="h-4 w-4 shrink-0 text-[#F97316]"
                                  aria-hidden="true"
                                />
                                Ready to Unlock
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-700">
                                <Clock
                                  className="h-4 w-4 shrink-0"
                                  aria-hidden="true"
                                />
                                {checklist.length - completedCount} Pending
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Checklist Completion Bar */}
                        <div className="flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${
                                allCriteriaMet || matchedCert
                                  ? 'bg-emerald-600'
                                  : 'bg-[#F97316]'
                              }`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-[#475569]">
                            {progressPct}%
                          </span>
                        </div>
                      </div>

                      {/* 6 Live Requirement Rows */}
                      <ul
                        className="divide-y divide-[#E2E8F0]"
                        aria-label={`Requirements for ${cand.courseTitle}`}
                      >
                        {checklist.map((item) => (
                          <li
                            key={item.key}
                            data-testid={`eligibility-item-${cand.enrollmentCode}-${item.key}`}
                            className="px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              {item.completed ? (
                                <CheckCircle2
                                  className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Clock
                                  className="h-4 w-4 shrink-0 mt-0.5 text-amber-600"
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                  <span className="font-semibold text-[#0B1F3A]">
                                    {item.label}
                                  </span>
                                  <span aria-hidden="true" className="text-[#CBD5E1]">
                                    ·
                                  </span>
                                  <span
                                    className={`font-bold ${
                                      item.completed
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                    }`}
                                  >
                                    {item.statusLabel}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                                  {item.detail}
                                </p>
                              </div>
                            </div>

                            {!item.completed &&
                              item.actionLabel &&
                              item.onAction && (
                                <button
                                  type="button"
                                  onClick={item.onAction}
                                  className="inline-flex items-center justify-center gap-1.5 self-start sm:self-center rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#174A85] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  {item.key === 'lessons' && (
                                    <BookOpen
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {item.key === 'assignments' && (
                                    <FileText
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {item.key === 'mcq_assessment' && (
                                    <ClipboardCheck
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {item.key === 'attendance' && (
                                    <CalendarCheck
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {item.key === 'fees' && (
                                    <Receipt
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>{item.actionLabel}</span>
                                  <ArrowRight
                                    className="h-3 w-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                </button>
                              )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Footer: Unlocked Certificate View/Download OR Ready State OR Summary Guidance */}
                    {matchedCert ? (
                      <div
                        data-testid={`eligibility-unlocked-${cand.enrollmentCode}`}
                        className="border-t border-emerald-200 bg-emerald-50/70 px-4 py-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="space-y-0.5">
                            <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                              <Award
                                className="h-4 w-4 text-[#F97316] shrink-0"
                                aria-hidden="true"
                              />
                              Certificate Unlocked — Official Institutional Credential
                            </p>
                            <p className="text-[11px] text-emerald-800">
                              Empower Educare India Pvt. Ltd. · IAF · MCA · MSME
                              · Grade {matchedCert.grade} (
                              {matchedCert.percentage.toFixed(1)}%)
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewCert({
                                cert: matchedCert,
                                tab: 'certificate',
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#174A85] cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            View / Print Certificate
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void exportOfficialCertificatePdf(matchedCert)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download PDF
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/verify/${encodeURIComponent(matchedCert.certificateNumber)}`
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Verify Online
                          </button>
                        </div>
                      </div>
                    ) : allCriteriaMet && cand.isEligibleWithoutOverride ? (
                      <div
                        data-testid={`eligibility-ready-${cand.enrollmentCode}`}
                        className="border-t border-[#BFDBFE] bg-[#F0F7FF] px-4 py-3.5 space-y-2.5"
                      >
                        <div className="space-y-0.5 text-xs">
                          <p className="font-bold text-[#0B1F3A] flex items-center gap-1.5">
                            <Award
                              className="h-4 w-4 text-[#F97316] shrink-0"
                              aria-hidden="true"
                            />
                            All Eligibility Criteria Met — Ready for Official
                            Certificate Release
                          </p>
                          <p className="text-[11px] text-[#475569]">
                            Qualified for Grade {cand.computedGrade} (
                            {cand.aggregatePercentage.toFixed(1)}%) under
                            Empower Educare India Pvt. Ltd. (IAF · MCA · MSME).
                            Your QR-verifiable certificate will appear here once
                            signed by Academic Administration.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenAccountTab) onOpenAccountTab();
                              else navigate('/student');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B1F3A] cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Request Certificate Release
                            <ArrowRight className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('/verify')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Verification Portal
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[11px] text-[#475569]">
                        Complete the pending step
                        {checklist.length - completedCount === 1 ? '' : 's'}{' '}
                        above to unlock your official QR-verifiable certificate
                        from Empower Educare India Pvt. Ltd.
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mx-5 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
          >
            {error}
          </div>
        )}

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {certificates.map((cert) => (
            <div
              key={cert.id}
              className="rounded-xl border border-[#CBD5E1] bg-white p-5 shadow-2xs space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold text-[#174A85]">
                    {cert.certificateNumber}
                  </p>
                  <h4 className="mt-1 text-base font-bold text-[#0B1F3A]">
                    {cert.courseTitle}
                  </h4>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Issued: {formatDateTime(cert.issuedAt)}
                  </p>
                </div>
                <span
                  className={`rounded px-2.5 py-1 text-[11px] font-bold ${
                    cert.status === 'VALID'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {cert.status}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center text-xs">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                    Score
                  </p>
                  <p className="font-bold text-[#0B1F3A]">
                    {cert.percentage.toFixed(1)}%
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                    Grade
                  </p>
                  <p className="font-bold text-[#174A85]">Grade {cert.grade}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-[#64748B]">
                    Result
                  </p>
                  <p className="font-bold text-emerald-700">
                    {cert.resultLabel}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewCert({ cert, tab: 'certificate' })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#174A85] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Preview / Print
                </button>
                <button
                  type="button"
                  onClick={() => void exportOfficialCertificatePdf(cert)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => void exportOfficialMarksheetPdf(cert)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Marksheet PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/verify/${encodeURIComponent(cert.certificateNumber)}`
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#174A85] hover:underline ml-auto cursor-pointer"
                >
                  Verify
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
          {!loading && certificates.length === 0 && (
            <div className="col-span-full py-10 text-center space-y-2">
              <Award className="mx-auto h-8 w-8 text-[#94A3B8]" />
              <p className="text-sm font-semibold text-[#0B1F3A]">
                No Certificates Issued Yet
              </p>
              <p className="text-xs text-[#64748B] max-w-md mx-auto">
                Complete your course modules, pass all required online exams
                with at least 33%, and settle course fees to receive your
                official QR-verifiable certificate.
              </p>
            </div>
          )}
        </div>
      </div>

      {previewCert && (
        <CertificatePreviewModal
          certificate={previewCert.cert}
          initialDocumentTab={previewCert.tab}
          onClose={() => setPreviewCert(null)}
        />
      )}
    </div>
  );
}

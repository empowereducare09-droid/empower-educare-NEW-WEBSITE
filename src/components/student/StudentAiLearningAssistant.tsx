import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  HelpCircle,
  Languages,
  ListChecks,
  Send,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { devPreviewStore } from '../../admin/services/devPreviewData';
import {
  AI_LEARNING_INTEGRITY_NOTICE,
  detectHinglishInput,
  generateStudentLearningReply,
  sanitizeAiPrompt,
  type AiLanguagePreference,
  type StudentAiAssistMode,
  type StudentLearningAssistReply,
} from '../../services/aiGuidanceEngine';

export interface StudentAiCourseContextOption {
  readonly courseId: string;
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
}

export interface StudentAiLearningAssistantProps {
  readonly contexts: readonly StudentAiCourseContextOption[];
  readonly activeCourseId?: string;
}

export function StudentAiLearningAssistant({
  contexts,
  activeCourseId,
}: StudentAiLearningAssistantProps) {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    activeCourseId ?? contexts[0]?.courseId ?? ''
  );
  const [language, setLanguage] = useState<AiLanguagePreference>('en');
  const [promptInput, setPromptInput] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [guardrailSnapshot, setGuardrailSnapshot] = useState(() =>
    devPreviewStore.getAiGuardrailStatus()
  );

  const activeContext: StudentAiCourseContextOption = useMemo(() => {
    const targetId = activeCourseId ?? selectedCourseId;
    return (
      contexts.find((c) => c.courseId === targetId) ??
      contexts[0] ?? {
        courseId: 'general',
        courseTitle: 'Empower Educare Enrolled Program',
        activeModuleTitle: null,
        activeLessonTitle: null,
        activeLessonNotes: null,
        progressPct: 0,
        completedLessons: 0,
        totalLessons: 0,
        pendingAssignmentTitles: [],
        lockedModuleTitles: [],
        incompleteLessonTitles: [],
      }
    );
  }, [activeCourseId, contexts, selectedCourseId]);

  const [reply, setReply] = useState<StudentLearningAssistReply>(() =>
    generateStudentLearningReply({
      mode: 'EXPLAIN',
      language: 'en',
      courseTitle: activeContext.courseTitle,
      activeModuleTitle: activeContext.activeModuleTitle,
      activeLessonTitle: activeContext.activeLessonTitle,
      activeLessonNotes: activeContext.activeLessonNotes,
      progressPct: activeContext.progressPct,
      completedLessons: activeContext.completedLessons,
      totalLessons: activeContext.totalLessons,
      pendingAssignmentTitles: activeContext.pendingAssignmentTitles,
      lockedModuleTitles: activeContext.lockedModuleTitles,
      incompleteLessonTitles: activeContext.incompleteLessonTitles,
    })
  );

  // Interactive self-check practice quiz state (purely local, never alters grades)
  const [practiceAnswers, setPracticeAnswers] = useState<
    Record<string, number>
  >({});
  const [practiceChecked, setPracticeChecked] = useState(false);

  const isEnabled = guardrailSnapshot.config.studentLearningAssistantEnabled;
  const isAssessmentAssistEnabled =
    isEnabled && guardrailSnapshot.config.aiAssessmentAssistanceEnabled;
  const remainingToday = Math.max(
    0,
    guardrailSnapshot.config.maxStudentDailyPrompts -
      guardrailSnapshot.studentDailyPromptsUsed
  );

  const runAssist = (mode: StudentAiAssistMode, customPrompt?: string) => {
    setErrorBanner(null);

    let cleanedPrompt: string | undefined;
    if (customPrompt !== undefined) {
      const check = sanitizeAiPrompt(
        customPrompt,
        guardrailSnapshot.config.maxPromptChars
      );
      if (!check.ok) {
        setErrorBanner(check.error ?? 'Invalid study question.');
        return;
      }
      cleanedPrompt = check.cleaned;
    }

    const quotaChannel =
      mode === 'PRACTICE_QUIZ' ? 'ASSESSMENT_ASSIST' : 'STUDENT_LMS';
    const estimatedTokens = mode === 'PRACTICE_QUIZ' ? 190 : 145;
    const quota = devPreviewStore.consumeAiQuota(quotaChannel, estimatedTokens);
    setGuardrailSnapshot(quota.snapshot);
    if (!quota.allowed) {
      setErrorBanner(
        quota.reason ?? 'Daily AI Study Assistant limit reached.'
      );
      return;
    }

    const nextLang: AiLanguagePreference =
      cleanedPrompt && detectHinglishInput(cleanedPrompt)
        ? 'hinglish'
        : language;
    if (nextLang !== language) {
      setLanguage(nextLang);
    }

    const nextReply = generateStudentLearningReply({
      mode,
      prompt: cleanedPrompt,
      language: nextLang,
      courseTitle: activeContext.courseTitle,
      activeModuleTitle: activeContext.activeModuleTitle,
      activeLessonTitle: activeContext.activeLessonTitle,
      activeLessonNotes: activeContext.activeLessonNotes,
      progressPct: activeContext.progressPct,
      completedLessons: activeContext.completedLessons,
      totalLessons: activeContext.totalLessons,
      pendingAssignmentTitles: activeContext.pendingAssignmentTitles,
      lockedModuleTitles: activeContext.lockedModuleTitles,
      incompleteLessonTitles: activeContext.incompleteLessonTitles,
    });

    setReply(nextReply);
    setPracticeAnswers({});
    setPracticeChecked(false);
    if (cleanedPrompt) {
      setPromptInput('');
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    runAssist('CHAT', promptInput);
  };

  const practiceScore = useMemo(() => {
    return reply.practiceQuestions.reduce((acc, q) => {
      return acc + (practiceAnswers[q.id] === q.correctIndex ? 1 : 0);
    }, 0);
  }, [practiceAnswers, reply.practiceQuestions]);

  return (
    <div
      data-testid="student-ai-learning-assistant"
      className="rounded-xl border border-[#CBD5E1] bg-white p-5 sm:p-6 shadow-xs space-y-5"
    >
      {/* Header & Guardrail Telemetry */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-[#E2E8F0] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#174A85]">
            <Sparkles className="h-4 w-4 text-[#F97316]" />
            <span>AI Study &amp; Practice Assistant</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A]">
            {activeContext.courseTitle}
          </h2>
          <p className="text-xs text-[#475569]">
            {activeContext.activeLessonTitle
              ? `Active Lesson Context: ${activeContext.activeLessonTitle}`
              : activeContext.activeModuleTitle
                ? `Active Module Context: ${activeContext.activeModuleTitle}`
                : 'Course-wide revision, practice drafts, and learning gap pointers'}
            {' · '}
            <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
              {activeContext.completedLessons}/{activeContext.totalLessons}{' '}
              lessons ({activeContext.progressPct}%)
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!activeCourseId && contexts.length > 1 && (
            <select
              aria-label="Select course context for AI Study Assistant"
              value={activeContext.courseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A]"
            >
              {contexts.map((c) => (
                <option key={c.courseId} value={c.courseId}>
                  {c.courseTitle}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-0.5 text-xs">
            <Languages className="ml-2 mr-1 h-3.5 w-3.5 text-[#174A85]" />
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded px-2 py-1 font-semibold cursor-pointer ${
                language === 'en'
                  ? 'bg-[#174A85] text-white'
                  : 'text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hinglish')}
              className={`rounded px-2 py-1 font-semibold cursor-pointer ${
                language === 'hinglish'
                  ? 'bg-[#174A85] text-white'
                  : 'text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              Hinglish
            </button>
          </div>

          <span className="font-mono text-[11px] tabular-nums rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[#475569]">
            Daily Assists Left: {remainingToday}/
            {guardrailSnapshot.config.maxStudentDailyPrompts}
          </span>
        </div>
      </div>

      {/* Permanent Non-Dismissible Academic Integrity & Non-Guarantee Banner */}
      <div
        role="note"
        className="rounded-lg border border-amber-300 bg-amber-50/90 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950"
      >
        <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed font-medium">
          {AI_LEARNING_INTEGRITY_NOTICE}
        </p>
      </div>

      {/* Guardrail Paused or Error Notice */}
      {(!isEnabled || errorBanner) && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-2 text-xs text-red-900"
        >
          <AlertCircle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {errorBanner ??
              'AI Study Assistant is currently paused by Empower Educare administration. All official course lessons, view-only study materials, assignments, exams, and certificates remain fully available.'}
          </p>
        </div>
      )}

      {isEnabled && !isAssessmentAssistEnabled && (
        <div
          role="status"
          className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 flex items-start gap-2 text-xs text-[#334155]"
        >
          <AlertCircle className="h-4 w-4 text-[#174A85] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            AI Assessment &amp; Practice Quiz Assistance (6.3) is currently
            paused by administration. Concept Q&amp;A, Revision Plans, and
            official LMS online exams remain fully available.
          </p>
        </div>
      )}

      {/* 4 One-Click Course-Context Study Mode Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <button
          type="button"
          disabled={!isEnabled || remainingToday === 0}
          onClick={() => runAssist('EXPLAIN')}
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            reply.mode === 'EXPLAIN'
              ? 'border-[#174A85] bg-[#EFF6FF] text-[#0B1F3A]'
              : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
          }`}
        >
          <BookOpen className="h-4 w-4 text-[#174A85] shrink-0" />
          <span>Explain Concept</span>
        </button>

        <button
          type="button"
          disabled={!isEnabled || remainingToday === 0}
          onClick={() => runAssist('REVISION')}
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            reply.mode === 'REVISION'
              ? 'border-[#174A85] bg-[#EFF6FF] text-[#0B1F3A]'
              : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
          }`}
        >
          <ClipboardList className="h-4 w-4 text-[#174A85] shrink-0" />
          <span>Study &amp; Revision Plan</span>
        </button>

        <button
          type="button"
          disabled={!isAssessmentAssistEnabled || remainingToday === 0}
          onClick={() => runAssist('PRACTICE_QUIZ')}
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            reply.mode === 'PRACTICE_QUIZ'
              ? 'border-[#174A85] bg-[#EFF6FF] text-[#0B1F3A]'
              : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
          }`}
        >
          <ListChecks className="h-4 w-4 text-[#F97316] shrink-0" />
          <span>Practice Quiz Draft</span>
        </button>

        <button
          type="button"
          disabled={!isEnabled || remainingToday === 0}
          onClick={() => runAssist('GAPS')}
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            reply.mode === 'GAPS'
              ? 'border-[#174A85] bg-[#EFF6FF] text-[#0B1F3A]'
              : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
          }`}
        >
          <Target className="h-4 w-4 text-[#F97316] shrink-0" />
          <span>Learning Gap Pointers</span>
        </button>
      </div>

      {/* Custom Doubt Input */}
      <form onSubmit={handleChatSubmit} className="flex flex-col sm:flex-row gap-2">
        <label htmlFor="student-ai-doubt-input" className="sr-only">
          Ask a concept or revision question
        </label>
        <input
          id="student-ai-doubt-input"
          type="text"
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          disabled={!isEnabled || remainingToday === 0}
          maxLength={guardrailSnapshot.config.maxPromptChars}
          placeholder={
            language === 'hinglish'
              ? 'Apna topic doubt likhein (e.g., CGST aur IGST kab lagta hai? ya Revision steps batao)...'
              : 'Ask a concept question about this lesson or course (English or Hinglish)...'
          }
          className="flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs sm:text-sm text-[#102A43] focus:border-[#174A85] focus:outline-none disabled:bg-slate-100"
        />
        <button
          type="submit"
          disabled={!isEnabled || remainingToday === 0 || !promptInput.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#174A85] disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Ask Study Assistant</span>
        </button>
      </form>

      {/* AI Study Output Card */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A]">
            {reply.heading}
          </h3>
          <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
            {reply.summary}
          </p>
        </div>

        {/* Bullet Guidance Points */}
        {reply.bulletPoints.length > 0 && (
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-[#1E293B]">
            {reply.bulletPoints.map((pt, idx) => (
              <li key={idx} className="leading-relaxed">
                {pt}
              </li>
            ))}
          </ul>
        )}

        {/* Interactive Practice Quiz Draft (Self-Check Only) */}
        {reply.practiceQuestions.length > 0 && (
          <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#174A85] flex items-center gap-1.5">
                <HelpCircle className="h-3.5 w-3.5" />
                Practice Quiz Draft (6.3 Practice Only — Strictly Separate from
                Official LMS Grades &amp; Certificates)
              </p>
              {practiceChecked && (
                <span className="font-mono text-xs font-bold tabular-nums rounded border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-800">
                  Self-Check Score: {practiceScore}/
                  {reply.practiceQuestions.length}
                </span>
              )}
            </div>

            <div className="space-y-3">
              {reply.practiceQuestions.map((q, qIdx) => {
                const chosen = practiceAnswers[q.id];
                return (
                  <div
                    key={q.id}
                    className="rounded-lg border border-[#CBD5E1] bg-white p-3.5 space-y-2.5"
                  >
                    <p className="text-xs sm:text-sm font-semibold text-[#0B1F3A]">
                      Q{qIdx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => {
                        const isSelected = chosen === oIdx;
                        const isCorrect = oIdx === q.correctIndex;
                        let styleClass =
                          'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] hover:border-[#174A85]';
                        if (practiceChecked) {
                          if (isCorrect) {
                            styleClass =
                              'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold';
                          } else if (isSelected && !isCorrect) {
                            styleClass =
                              'border-red-300 bg-red-50 text-red-900';
                          }
                        } else if (isSelected) {
                          styleClass =
                            'border-[#174A85] bg-[#EFF6FF] text-[#0B1F3A] font-semibold';
                        }
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={practiceChecked}
                            onClick={() =>
                              setPracticeAnswers((prev) => ({
                                ...prev,
                                [q.id]: oIdx,
                              }))
                            }
                            className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer disabled:cursor-default ${styleClass}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {practiceChecked && (
                      <p className="text-xs text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-3 py-2">
                        <span className="font-bold text-[#174A85]">
                          Explanation:{' '}
                        </span>
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!practiceChecked ? (
                <button
                  type="button"
                  onClick={() => setPracticeChecked(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#174A85] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B1F3A] cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Check Practice Answers
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPracticeAnswers({});
                    setPracticeChecked(false);
                  }}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Retry Practice Draft
                </button>
              )}
            </div>
          </div>
        )}

        {/* Live Course Learning Gap Pointers */}
        {reply.learningGaps.length > 0 && (
          <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
              Course-Tied Learning Gap Pointers (Read-Only LMS Check)
            </p>
            <ul className="space-y-1.5 text-xs text-[#334155]">
              {reply.learningGaps.map((gap, idx) => (
                <li
                  key={idx}
                  className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2"
                >
                  {gap}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

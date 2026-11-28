import { ArrowRight, CheckCircle2, PhoneCall, RotateCcw, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  formatClassroomSummary,
  formatDuration,
  formatInr,
  hasVerifiedCombinedFee,
  hasVerifiedCommercialInfo,
  hasVerifiedDuration,
  hasVerifiedModuleOutline,
  listPublicCourses,
} from '../services/courseService';
import { submitCareerQuizLead } from '../services/enquiryService';
import type { EnquirySubmissionResult, LearningMode } from '../types';
import { CourseMasterRecord } from '../types/courseMaster';
import { AiCareerCounselorPanel } from './ai/AiCareerCounselorPanel';

interface CareerQuizModalProps {
  onClose: () => void;
  onSelectCourse: (slug: string) => void;
  onEnquireCourse: (slug: string, sourceNote: string) => void;
}

interface QuizAnswers {
  background: string;
  goal: string;
  mode: string;
  timeline: string;
}

interface QuizRecommendation {
  primary: CourseMasterRecord;
  secondary: CourseMasterRecord | null;
  reason: string;
}

const NOT_ANNOUNCED = 'Not yet announced';

/**
 * Matches a publicly visible course from the Central Course Master using domain keywords
 * without hardcoding course slugs, titles, fees, or durations.
 */
function findPublicCourseByKeywords(
  publicCourses: readonly CourseMasterRecord[],
  keywords: readonly string[],
  excludeId?: string
): CourseMasterRecord | undefined {
  const tokenPatterns = keywords.map(
    (k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
  );
  return publicCourses.find((course) => {
    if (excludeId && course.id === excludeId) return false;
    const text = `${course.name} ${course.fullForm ?? ''}`;
    return tokenPatterns.every((pattern) => pattern.test(text));
  });
}

function pickSecondaryCourse(
  publicCourses: readonly CourseMasterRecord[],
  primary: CourseMasterRecord,
  candidateKeywordGroups: readonly (readonly string[])[]
): CourseMasterRecord | null {
  for (const group of candidateKeywordGroups) {
    const match = findPublicCourseByKeywords(publicCourses, group, primary.id);
    if (match) return match;
  }
  return publicCourses.find((c) => c.id !== primary.id) ?? null;
}

function recommendCourses(
  ans: QuizAnswers,
  publicCourses: readonly CourseMasterRecord[]
): QuizRecommendation | null {
  if (publicCourses.length === 0) return null;

  const fallbackPrimary = publicCourses[0];

  if (ans.goal === 'complete-accounting') {
    if (ans.timeline === '12-months') {
      const primary =
        findPublicCourseByKeywords(publicCourses, ['adfa']) ??
        findPublicCourseByKeywords(publicCourses, ['cae']) ??
        fallbackPrimary;
      const secondary = pickSecondaryCourse(publicCourses, primary, [
        ['cae'],
        ['tallyprime', 'ultimate'],
      ]);
      return {
        primary,
        secondary,
        reason:
          'Matched to your preference for comprehensive long-term accounting education from Empower Educare’s official course catalogue.',
      };
    }

    const primary =
      findPublicCourseByKeywords(publicCourses, ['cae']) ??
      findPublicCourseByKeywords(publicCourses, ['tallyprime', 'ultimate']) ??
      fallbackPrimary;
    const secondary = pickSecondaryCourse(publicCourses, primary, [
      ['tallyprime', 'ultimate'],
      ['adfa'],
    ]);
    return {
      primary,
      secondary,
      reason:
        'Matched to your accounting career goal and focused training timeline using verified catalogue records.',
    };
  }

  if (ans.goal === 'tally-gst') {
    if (ans.background === 'beginner') {
      const primary =
        findPublicCourseByKeywords(publicCourses, ['tallyprime', 'basicpro']) ??
        findPublicCourseByKeywords(publicCourses, ['tallyprime', 'essentials']) ??
        findPublicCourseByKeywords(publicCourses, ['tallyprime', 'ultimate']) ??
        fallbackPrimary;
      const secondary = pickSecondaryCourse(publicCourses, primary, [
        ['tallyprime', 'ultimate'],
        ['tallyprime', 'essentials'],
      ]);
      return {
        primary,
        secondary,
        reason:
          'Matched to your beginner background and TallyPrime focus from Empower Educare’s official catalogue.',
      };
    }

    const primary =
      findPublicCourseByKeywords(publicCourses, ['tallyprime', 'ultimate']) ??
      findPublicCourseByKeywords(publicCourses, ['tallyprime', 'taxation']) ??
      fallbackPrimary;
    const secondary = pickSecondaryCourse(publicCourses, primary, [
      ['cae'],
      ['excel'],
      ['tallyprime', 'taxation'],
    ]);
    return {
      primary,
      secondary,
      reason:
        'Matched to your focus on advanced TallyPrime accounting, GST, TDS, and business workflows.',
    };
  }

  if (ans.goal === 'excel-office') {
    if (ans.background === 'working' || ans.background === 'graduate') {
      const primary =
        findPublicCourseByKeywords(publicCourses, ['excel']) ??
        findPublicCourseByKeywords(publicCourses, ['office']) ??
        fallbackPrimary;
      const secondary = pickSecondaryCourse(publicCourses, primary, [['office'], ['adca']]);
      return {
        primary,
        secondary,
        reason:
          'Matched to your goal of strengthening spreadsheet and office productivity skills.',
      };
    }

    const primary =
      findPublicCourseByKeywords(publicCourses, ['office']) ??
      findPublicCourseByKeywords(publicCourses, ['excel']) ??
      fallbackPrimary;
    const secondary = pickSecondaryCourse(publicCourses, primary, [['excel'], ['boc']]);
    return {
      primary,
      secondary,
      reason:
        'Matched to your goal of building practical MS Office and workplace computer skills.',
    };
  }

  if (ans.goal === 'govt-ccc') {
    const primary =
      findPublicCourseByKeywords(publicCourses, ['ccc']) ??
      findPublicCourseByKeywords(publicCourses, ['boc']) ??
      fallbackPrimary;
    const secondary = pickSecondaryCourse(publicCourses, primary, [['boc'], ['dca']]);
    return {
      primary,
      secondary,
      reason:
        'Matched to your preference for computer concept certification and foundational IT preparation.',
    };
  }

  if (ans.goal === 'communication-job') {
    const primary =
      findPublicCourseByKeywords(publicCourses, ['career', 'yatra']) ??
      findPublicCourseByKeywords(publicCourses, ['spoken', 'english']) ??
      fallbackPrimary;
    const secondary = pickSecondaryCourse(publicCourses, primary, [
      ['spoken', 'english'],
      ['personality'],
    ]);
    return {
      primary,
      secondary,
      reason:
        'Matched to your focus on career clarity, workplace communication, and personal confidence.',
    };
  }

  const primary =
    findPublicCourseByKeywords(publicCourses, ['boc']) ??
    findPublicCourseByKeywords(publicCourses, ['office']) ??
    fallbackPrimary;
  const secondary = pickSecondaryCourse(publicCourses, primary, [['office'], ['dca']]);
  return {
    primary,
    secondary,
    reason:
      'Matched to help you begin with foundational computer education from Empower Educare’s official catalogue.',
  };
}

export function CareerQuizModal({
  onClose,
  onSelectCourse,
  onEnquireCourse,
}: CareerQuizModalProps) {
  const publicCourses = useMemo(() => listPublicCourses(), []);
  const [modalMode, setModalMode] = useState<'quiz' | 'ai_counselor'>('quiz');
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>({
    background: '',
    goal: '',
    mode: '',
    timeline: '',
  });
  const [showCallbackForm, setShowCallbackForm] = useState(false);
  const [callbackName, setCallbackName] = useState('');
  const [callbackMobile, setCallbackMobile] = useState('');
  const [callbackEmail, setCallbackEmail] = useState('');
  const [callbackConsent, setCallbackConsent] = useState(false);
  const [callbackHoneypot, setCallbackHoneypot] = useState('');
  const [callbackSubmitting, setCallbackSubmitting] = useState(false);
  const [callbackErrors, setCallbackErrors] = useState<Record<string, string>>({});
  const [callbackResult, setCallbackResult] = useState<EnquirySubmissionResult | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const questions = [
    {
      key: 'background' as const,
      title: 'What best describes your current background?',
      options: [
        { value: 'beginner', label: '10th / 12th Student or First-Time Computer Learner' },
        { value: 'graduate', label: 'B.Com / B.A / B.Sc / BBA College Student or Graduate' },
        { value: 'working', label: 'Working Billing / Office Executive Upgrading Skills' },
        { value: 'business', label: 'Business Owner / Family Enterprise Manager' },
      ],
    },
    {
      key: 'goal' as const,
      title: 'What is your primary career or learning objective?',
      options: [
        { value: 'complete-accounting', label: 'Complete Accounting, GST, TDS & Career Readiness' },
        { value: 'tally-gst', label: 'TallyPrime Accounting, Inventory & Taxation Skills' },
        { value: 'excel-office', label: 'MS Excel & Office Productivity Skills' },
        { value: 'govt-ccc', label: 'Computer Concepts (CCC) & Foundational Computer Skills' },
        { value: 'communication-job', label: 'Career Clarity, Spoken English & Personal Growth' },
      ],
    },
    {
      key: 'timeline' as const,
      title: 'How much time can you dedicate to your program?',
      options: [
        { value: '2-3-months', label: 'Short Focus (Quick Skill Upgrade)' },
        { value: '4-6-months', label: 'Medium-Term Professional Program' },
        { value: '12-months', label: 'Extended Comprehensive Program' },
      ],
    },
    {
      key: 'mode' as const,
      title: 'Which learning mode works best for you?',
      options: [
        { value: 'Online', label: 'Online Learning (Study from Anywhere)' },
        { value: 'Classroom', label: 'Classroom Training (Where Available · Separate Fee)' },
        { value: 'Hybrid', label: 'Hybrid (Online + Optional Classroom Where Available)' },
      ],
    },
  ];

  const isDone = step >= questions.length;
  const recommendation = isDone ? recommendCourses(answers, publicCourses) : null;

  const chooseOption = (key: keyof QuizAnswers, value: string) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setStep((s) => s + 1);
  };

  const primary = recommendation?.primary;
  const primaryCommercialVerified = primary ? hasVerifiedCommercialInfo(primary) : false;
  const primaryDurationVerified = primary ? hasVerifiedDuration(primary) : false;
  const primaryModulesVerified = primary ? hasVerifiedModuleOutline(primary) : false;
  const primaryOnlineFee = primary ? formatInr(primary.commercial.onlineCourseFeeInr) : null;
  const primaryDuration = primary ? formatDuration(primary.academic.durationMonths) : null;
  const primaryAccess = primary
    ? primary.academic.durationLabel === '45 Days' &&
      primary.digitalAccess.totalAccessMonths === 3 &&
      primary.digitalAccess.additionalAccessMonths === 1.5
      ? '90 Days'
      : formatDuration(primary.digitalAccess.totalAccessMonths)
    : null;
  const primaryClassroomSummary = primary
    ? formatClassroomSummary(primary.commercial.optionalClassroom)
    : null;
  const primaryCombinedTotal =
    primary && hasVerifiedCombinedFee(primary)
      ? formatInr(primary.commercial.optionalClassroom?.combinedTotalInr)
      : null;

  const resetCallbackState = () => {
    setShowCallbackForm(false);
    setCallbackName('');
    setCallbackMobile('');
    setCallbackEmail('');
    setCallbackConsent(false);
    setCallbackHoneypot('');
    setCallbackErrors({});
    setCallbackResult(null);
  };

  const handleCallbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!primary) return;
    setCallbackSubmitting(true);
    setCallbackErrors({});
    const preferredMode: LearningMode =
      answers.mode === 'Classroom' || answers.mode === 'Hybrid' ? answers.mode : 'Online';
    const result = await submitCareerQuizLead({
      fullName: callbackName,
      mobile: callbackMobile,
      email: callbackEmail || undefined,
      recommendedCourseSlug: primary.slug,
      recommendedCourseTitle: primary.name,
      learningMode: preferredMode,
      answers: {
        background: answers.background || undefined,
        goal: answers.goal || undefined,
        timeline: answers.timeline || undefined,
        mode: preferredMode,
      },
      consentAccepted: callbackConsent,
      websiteHoneypot: callbackHoneypot,
    });
    setCallbackSubmitting(false);
    if (!result.ok) {
      setCallbackErrors(result.errors ?? { form: result.notice });
      return;
    }
    setCallbackResult(result);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#102A43]/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto ee-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Free Career Assessment and Course Recommendation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-3xl rounded-xl border border-[#E5E7EB] shadow-2xl overflow-hidden my-auto ee-modal-panel">
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#174A85]">
              Empower Educare Guidance Tool · Instant &amp; Free
            </p>
            <h3 className="text-lg font-bold text-[#174A85]">
              Free Career Assessment &amp; AI Counselor
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close career assessment"
            className="p-2 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#102A43] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-0 border-b border-[#E5E7EB] bg-[#F8FAFC] flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setModalMode('quiz')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              modalMode === 'quiz'
                ? 'border-[#174A85] text-[#0B1F3A]'
                : 'border-transparent text-[#64748B] hover:text-[#102A43]'
            }`}
          >
            Quick 4-Step Quiz
          </button>
          <button
            type="button"
            onClick={() => setModalMode('ai_counselor')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              modalMode === 'ai_counselor'
                ? 'border-[#F97316] text-[#0B1F3A]'
                : 'border-transparent text-[#64748B] hover:text-[#102A43]'
            }`}
          >
            AI Career Counselor &amp; Compare (English / Hinglish)
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {modalMode === 'ai_counselor' ? (
            <AiCareerCounselorPanel
              compact
              onSelectCourse={(slug) => {
                onClose();
                onSelectCourse(slug);
              }}
              onEnquireCourse={(slug, sourceNote) => {
                onClose();
                onEnquireCourse(slug, sourceNote);
              }}
            />
          ) : !isDone ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span className="font-mono tabular-nums font-semibold text-[#174A85]">
                  Question {step + 1} of {questions.length}
                </span>
                <span>No registration required</span>
              </div>

              <div className="w-full bg-[#E5E7EB] h-2 rounded-full overflow-hidden">
                <div
                  className="bg-[#F6A45B] h-full transition-all duration-200 ease-out"
                  style={{ width: `${((step + 1) / questions.length) * 100}%` }}
                />
              </div>

              <h4 className="text-xl font-bold text-[#102A43]">{questions[step].title}</h4>

              <div className="grid grid-cols-1 gap-3">
                {questions[step].options.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => chooseOption(questions[step].key, opt.value)}
                    className="group w-full text-left px-4 py-3.5 rounded-lg border border-[#E5E7EB] hover:border-[#F6A45B] hover:bg-[#F6A45B]/12 transition-colors duration-150 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="text-sm font-medium text-[#102A43] group-hover:text-[#174A85] transition-colors">
                      {opt.label}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#174A85] group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </button>
                ))}
              </div>

              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="text-xs font-medium text-[#174A85] hover:text-[#102A43] transition-colors cursor-pointer"
                >
                  ← Back to previous question
                </button>
              )}
            </div>
          ) : recommendation && primary ? (
            <div className="space-y-6 ee-reveal">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#174A85] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#174A85]">
                    Recommended Course · Preferred Mode: {answers.mode}
                  </p>
                  <h4 className="text-xl font-bold text-[#102A43] mt-1">{primary.name}</h4>
                  {primary.fullForm && (
                    <p className="text-xs font-medium text-[#174A85] mt-0.5">{primary.fullForm}</p>
                  )}
                  <p className="text-sm text-[#64748B] mt-1.5 leading-relaxed">
                    {recommendation.reason}
                  </p>
                </div>
              </div>

              {/* Verified Course Details OR Honest Catalogue-Only Box */}
              <div className="p-5 bg-[#F6A45B]/12 border border-[#F6A45B] rounded-xl space-y-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#102A43] font-medium">
                  <span>
                    {primaryCommercialVerified
                      ? 'Verified Details'
                      : 'Catalogue Listing · Details Being Updated'}
                  </span>
                  {primaryDurationVerified && primaryDuration && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Academic Duration: {primaryDuration}</span>
                    </>
                  )}
                  {primaryModulesVerified && primary.academic.moduleCount !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{primary.academic.moduleCount} Verified Modules</span>
                    </>
                  )}
                  {primary.aiPowered === true && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>AI-Powered</span>
                    </>
                  )}
                </div>

                {primaryCommercialVerified && primaryOnlineFee ? (
                  <div className="space-y-3 pt-3 border-t border-[#F6A45B]/45">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs text-[#64748B]">Verified Online Course Fee</p>
                        <p className="text-lg font-bold font-mono text-[#102A43] tabular-nums">
                          {primaryOnlineFee}
                        </p>
                        {primaryAccess && (
                          <p className="text-xs text-[#64748B]">Digital Access: {primaryAccess}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-xs text-[#64748B]">
                          Optional Classroom Training (Separate)
                        </p>
                        <p className="text-xs font-semibold text-[#174A85] leading-relaxed mt-0.5">
                          {primary.commercial.optionalClassroom?.available === false
                            ? 'Classroom Training: Not Required'
                            : primaryClassroomSummary ?? NOT_ANNOUNCED}
                        </p>
                        {primaryCombinedTotal && (
                          <p className="text-xs text-[#102A43] font-mono font-semibold mt-1">
                            Combined Total: {primaryCombinedTotal}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-[#F6A45B]/45 space-y-2 text-xs text-[#102A43]">
                    <p className="leading-relaxed">
                      Detailed course information is being updated. Please contact Empower Educare
                      for current course details.
                    </p>
                    <p className="text-[#64748B]">
                      Online Course Fee: {NOT_ANNOUNCED} · Academic Duration: {NOT_ANNOUNCED}
                    </p>
                  </div>
                )}
              </div>

              {recommendation.secondary && (
                <div className="p-4 border border-[#E5E7EB] rounded-lg flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#64748B]">
                      Alternative Match ·{' '}
                      {hasVerifiedCommercialInfo(recommendation.secondary)
                        ? 'Verified Details Available'
                        : 'Details Being Updated'}
                    </p>
                    <p className="text-sm font-semibold text-[#102A43]">
                      {recommendation.secondary.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectCourse(recommendation.secondary!.slug);
                    }}
                    className="text-xs font-semibold text-[#174A85] hover:text-[#102A43] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    View Course →
                  </button>
                </div>
              )}

              {/* Optional Instant Counselor Callback Lead Capture */}
              <div className="p-4 rounded-xl border border-[#174A85]/20 bg-[#F0F7FF] space-y-3">
                {callbackResult?.ok ? (
                  <div className="space-y-1.5 text-xs text-[#102A43]" aria-live="polite">
                    <p className="font-bold text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      {callbackResult.mode === 'backend_accepted'
                        ? 'Callback Request Registered in Admissions CRM'
                        : 'Callback Details Validated (Preview Fallback)'}
                    </p>
                    <p className="text-[#475569] leading-relaxed">{callbackResult.notice}</p>
                    {callbackResult.enquiryRef && (
                      <p className="font-semibold">
                        Reference ID:{' '}
                        <span className="font-mono bg-white border border-emerald-200 px-2 py-0.5 rounded text-emerald-800">
                          {callbackResult.enquiryRef}
                        </span>
                      </p>
                    )}
                  </div>
                ) : !showCallbackForm ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-[#0B1F3A] flex items-center gap-1.5">
                        <PhoneCall className="w-3.5 h-3.5 text-[#F97316]" />
                        Want a free counselor call for {primary.name}?
                      </p>
                      <p className="text-xs text-[#475569]">
                        Share your mobile number directly here — your assessment answers are
                        attached automatically.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCallbackForm(true)}
                      className="px-3.5 py-2 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer whitespace-nowrap"
                    >
                      Request Counselor Callback
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleCallbackSubmit} className="space-y-3" noValidate>
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[#0B1F3A]">
                        Request Free Counselor Callback
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowCallbackForm(false)}
                        className="text-xs text-[#64748B] hover:text-[#102A43] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    {/* Honeypot */}
                    <div className="sr-only" aria-hidden="true">
                      <label htmlFor="quiz-hp">Website</label>
                      <input
                        id="quiz-hp"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={callbackHoneypot}
                        onChange={(e) => setCallbackHoneypot(e.target.value)}
                      />
                    </div>

                    {callbackErrors.form && (
                      <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                        {callbackErrors.form}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="quiz-name" className="block text-xs font-semibold text-[#102A43] mb-1">
                          Full Name *
                        </label>
                        <input
                          id="quiz-name"
                          type="text"
                          value={callbackName}
                          onChange={(e) => setCallbackName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#102A43]"
                        />
                        {callbackErrors.fullName && (
                          <p className="text-xs text-red-700 mt-1">{callbackErrors.fullName}</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="quiz-mobile" className="block text-xs font-semibold text-[#102A43] mb-1">
                          10-Digit Mobile *
                        </label>
                        <input
                          id="quiz-mobile"
                          type="tel"
                          value={callbackMobile}
                          onChange={(e) => setCallbackMobile(e.target.value)}
                          placeholder="e.g. 9876543210"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#102A43]"
                        />
                        {callbackErrors.mobile && (
                          <p className="text-xs text-red-700 mt-1">{callbackErrors.mobile}</p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="quiz-email" className="block text-xs font-semibold text-[#102A43] mb-1">
                        Email (Optional)
                      </label>
                      <input
                        id="quiz-email"
                        type="email"
                        value={callbackEmail}
                        onChange={(e) => setCallbackEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#102A43]"
                      />
                      {callbackErrors.email && (
                        <p className="text-xs text-red-700 mt-1">{callbackErrors.email}</p>
                      )}
                    </div>

                    <label className="flex items-start gap-2 text-xs text-[#102A43] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={callbackConsent}
                        onChange={(e) => setCallbackConsent(e.target.checked)}
                        className="mt-0.5 accent-[#174A85]"
                      />
                      <span>
                        I consent to Empower Educare contacting me about {primary.name}. *
                      </span>
                    </label>
                    {callbackErrors.consentAccepted && (
                      <p className="text-xs text-red-700">{callbackErrors.consentAccepted}</p>
                    )}

                    <button
                      type="submit"
                      disabled={callbackSubmitting}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg ee-btn-orange cursor-pointer disabled:opacity-60"
                    >
                      {callbackSubmitting ? 'Sending...' : 'Confirm Callback Request'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep(0);
                    setAnswers({ background: '', goal: '', mode: '', timeline: '' });
                    resetCallbackState();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#102A43] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retake Assessment
                </button>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectCourse(primary.slug);
                    }}
                    className="px-4 py-2 text-sm font-semibold rounded-lg cursor-pointer ee-btn-outline"
                  >
                    View Course Details
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEnquireCourse(primary.slug, `Career Assessment (${answers.mode})`);
                    }}
                    className="px-4 py-2 text-sm font-bold rounded-lg cursor-pointer ee-btn-orange"
                  >
                    Enquire for This Course
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 space-y-3">
              <p className="text-sm text-[#64748B]">
                No publicly visible courses are currently available for recommendation.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ee-btn-outline"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

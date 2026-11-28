import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  GraduationCap,
  MessageCircle,
  MessageSquare,
  PhoneCall,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { devPreviewStore } from '../../admin/services/devPreviewData';
import {
  BRAND_CONTACT,
} from '../../data/brandConfig';
import { getOfficialWhatsAppQuickConnectUrl } from '../../config/campusContact';
import {
  AI_WIDGET_BOTTOM_DISCLAIMER,
  COUNSELOR_QUICK_PILLS,
  detectHinglishInput,
  generateCareerCounselorReply,
  recommendCoursesFrom3StepFinder,
  sanitizeAiPrompt,
  type AiLanguagePreference,
  type CareerCounselorReply,
  type FinderGoalId,
  type FinderQualificationId,
} from '../../services/aiGuidanceEngine';
import {
  formatDuration,
  formatInr,
  hasVerifiedCommercialInfo,
  listPublicCourses,
} from '../../services/courseService';
import { submitCareerQuizLead } from '../../services/enquiryService';
import type { LearningMode } from '../../types';

export interface EmpowerAiCounselorWidgetProps {
  readonly navigate: (path: string) => void;
  readonly currentPath?: string;
}

type WidgetTab = 'chat' | 'finder' | 'callback';

interface WidgetChatTurn {
  readonly id: string;
  readonly userPrompt: string;
  readonly reply: CareerCounselorReply;
}

const FINDER_GOAL_OPTIONS: readonly {
  readonly id: FinderGoalId;
  readonly labelEn: string;
  readonly labelHi: string;
  readonly detailEn: string;
}[] = [
  {
    id: 'ACCOUNTING_GST',
    labelEn: 'Accounting, TallyPrime & GST',
    labelHi: 'Accounting, TallyPrime & GST',
    detailEn: 'TallyPrime, GST billing, TDS, CAE & ADFA',
  },
  {
    id: 'EXCEL_OFFICE',
    labelEn: 'Excel, MIS & Office Skills',
    labelHi: 'Excel, MIS & Office Productivity',
    detailEn: 'Advanced Excel dashboards & MS Office Expert',
  },
  {
    id: 'COMPUTER_GOVT',
    labelEn: 'Computer Basics & Govt Prep',
    labelHi: 'Computer Basics, CCC & ADCA',
    detailEn: 'BOC, CCC, DCA & 12-month ADCA diploma',
  },
  {
    id: 'CAREER_COMM_BIZ',
    labelEn: 'Career Clarity, English & Business',
    labelHi: 'Career Yatra, Spoken English & Business',
    detailEn: 'Career Yatra, Spoken English, Digital Marketing, HR/Sales',
  },
];

const FINDER_QUAL_OPTIONS: readonly {
  readonly id: FinderQualificationId;
  readonly labelEn: string;
  readonly labelHi: string;
}[] = [
  {
    id: '10TH_12TH',
    labelEn: '10th / 12th / School Student',
    labelHi: '10th / 12th / School Student',
  },
  {
    id: 'BCOM_GRADUATE',
    labelEn: 'B.Com / College / Graduate',
    labelHi: 'B.Com / College / Graduate',
  },
  {
    id: 'WORKING_BUSINESS',
    labelEn: 'Working Professional / Business Owner',
    labelHi: 'Working Professional / Business Owner',
  },
  {
    id: 'COMPLETE_BEGINNER',
    labelEn: 'Complete Beginner (No Computer/Accounting Background)',
    labelHi: 'Complete Beginner (Zero Experience)',
  },
];

const FINDER_MODE_OPTIONS: readonly {
  readonly id: LearningMode;
  readonly labelEn: string;
  readonly subEn: string;
}[] = [
  {
    id: 'Online',
    labelEn: '100% Online (Student Portal LMS)',
    subEn: 'Learn from anywhere with notes, e-books & online exams',
  },
  {
    id: 'Classroom',
    labelEn: 'Varanasi Classroom (Nichibagh Campus)',
    subEn: 'Optional in-person practical lab sessions (separate fee)',
  },
  {
    id: 'Hybrid',
    labelEn: 'Hybrid (Online LMS + Varanasi Lab)',
    subEn: '24×7 online modules plus Nichibagh lab practice',
  },
];

export function EmpowerAiCounselorWidget({
  navigate,
}: EmpowerAiCounselorWidgetProps) {
  const publicCourses = useMemo(() => listPublicCourses(), []);
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<WidgetTab>('chat');
  const [language, setLanguage] = useState<AiLanguagePreference>('en');
  const [showAllPills, setShowAllPills] = useState(false);
  const [promptInput, setPromptInput] = useState('');
  const [promptError, setPromptError] = useState<string | null>(null);
  const [guardrailSnapshot, setGuardrailSnapshot] = useState(() =>
    devPreviewStore.getAiGuardrailStatus()
  );

  // Refresh guardrail snapshot whenever widget opens (honors live Admin Settings toggles)
  useEffect(() => {
    if (isOpen) {
      setGuardrailSnapshot(devPreviewStore.getAiGuardrailStatus());
    }
  }, [isOpen]);

  const initialReply = useMemo(
    () =>
      generateCareerCounselorReply({
        prompt: 'welcome',
        preferredLanguage: 'en',
        publicCourses,
      }),
    [publicCourses]
  );

  const [turns, setTurns] = useState<readonly WidgetChatTurn[]>([
    {
      id: 'widget-welcome',
      userPrompt: '',
      reply: initialReply,
    },
  ]);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (isOpen && activeTab === 'chat' && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [turns, isOpen, activeTab]);

  // 3-Step Course Finder State
  const [finderStep, setFinderStep] = useState<1 | 2 | 3 | 4>(1);
  const [finderGoal, setFinderGoal] = useState<FinderGoalId | null>(null);
  const [finderQual, setFinderQual] = useState<FinderQualificationId | null>(null);
  const [finderMode, setFinderMode] = useState<LearningMode>('Online');

  const finderResult = useMemo(() => {
    if (!finderGoal || !finderQual) return null;
    return recommendCoursesFrom3StepFinder({
      goal: finderGoal,
      qualification: finderQual,
      mode: finderMode,
      language,
      publicCourses,
    });
  }, [finderGoal, finderQual, finderMode, language, publicCourses]);

  // Callback Lead State (supports AI_CAREER_COUNSELOR and CAREER_QUIZ attribution)
  const [leadAttribution, setLeadAttribution] = useState<
    'AI_CAREER_COUNSELOR' | 'CAREER_QUIZ'
  >('AI_CAREER_COUNSELOR');
  const [leadName, setLeadName] = useState('');
  const [leadMobile, setLeadMobile] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadCourseSlug, setLeadCourseSlug] = useState(
    publicCourses[0]?.slug ?? ''
  );
  const [leadMode, setLeadMode] = useState<LearningMode>('Online');
  const [leadConsent, setLeadConsent] = useState(false);
  const [leadHoneypot, setLeadHoneypot] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSuccess, setLeadSuccess] = useState<{
    readonly enquiryRef: string;
    readonly sourceLabel: string;
    readonly notice: string;
  } | null>(null);

  const isPublicAiEnabled =
    guardrailSnapshot.config.publicCareerCounselorEnabled;
  const remainingTurns = Math.max(
    0,
    guardrailSnapshot.config.maxPublicSessionTurns -
      guardrailSnapshot.publicSessionTurnsUsed
  );

  const latestReply = turns[turns.length - 1]?.reply ?? initialReply;
  const activeCourseForEnroll =
    (activeTab === 'finder' && finderResult?.recommendedCourses[0]) ||
    latestReply.recommendedCourses[0] ||
    null;

  const handleAsk = (rawText: string) => {
    setPromptError(null);
    const liveStatus = devPreviewStore.getAiGuardrailStatus();
    setGuardrailSnapshot(liveStatus);

    const sanitized = sanitizeAiPrompt(
      rawText,
      liveStatus.config.maxPromptChars
    );
    if (!sanitized.ok) {
      setPromptError(sanitized.error ?? 'Please enter a valid question.');
      return;
    }

    const quota = devPreviewStore.consumeAiQuota('PUBLIC_CAREER');
    setGuardrailSnapshot(quota.snapshot);
    if (!quota.allowed) {
      setPromptError(
        quota.reason ??
          'AI Career Counselor session limit reached. Use Human Help (WhatsApp) or Callback below.'
      );
      return;
    }

    const inferredLang: AiLanguagePreference = detectHinglishInput(
      sanitized.cleaned
    )
      ? 'hinglish'
      : language;
    if (inferredLang !== language) {
      setLanguage(inferredLang);
    }

    const reply = generateCareerCounselorReply({
      prompt: sanitized.cleaned,
      preferredLanguage: inferredLang,
      publicCourses,
    });

    setTurns((prev) => [
      ...prev,
      {
        id: `w-turn-${Date.now()}-${prev.length}`,
        userPrompt: sanitized.cleaned,
        reply,
      },
    ]);

    if (reply.recommendedCourses[0]) {
      setLeadCourseSlug(reply.recommendedCourses[0].slug);
    }
    setLeadAttribution('AI_CAREER_COUNSELOR');
    setPromptInput('');
    setActiveTab('chat');
  };

  const handlePromptSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleAsk(promptInput);
  };

  const handleOpenCourse = (slug: string) => {
    setIsOpen(false);
    navigate(`/courses/${slug}`);
  };

  const handleEnrollAction = (
    courseSlug?: string,
    modeOverride?: LearningMode,
    sourceOverride?: 'ai-career-counselor' | 'career-assessment'
  ) => {
    const params = new URLSearchParams();
    const targetSlug = courseSlug ?? activeCourseForEnroll?.slug;
    if (targetSlug) {
      params.set('course', targetSlug);
    }
    if (modeOverride) {
      params.set('mode', modeOverride);
    }
    params.set(
      'source',
      sourceOverride ??
        (activeTab === 'finder' ? 'career-assessment' : 'ai-career-counselor')
    );
    setIsOpen(false);
    navigate(`/admissions?${params.toString()}`);
  };

  const handleLeadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLeadError(null);
    if (leadHoneypot.trim()) return;

    if (!leadConsent) {
      setLeadError(
        language === 'hinglish'
          ? 'Callback request bhejne ke liye consent checkbox par tick zaroori hai.'
          : 'Please tick the explicit consent checkbox before submitting your callback request.'
      );
      return;
    }

    const chosenCourse =
      publicCourses.find((c) => c.slug === leadCourseSlug) ??
      activeCourseForEnroll ??
      publicCourses[0];
    const courseSlug = chosenCourse?.slug ?? 'general-counselling';
    const courseTitle = chosenCourse?.name ?? 'General Career Guidance';
    const lastQuestion =
      [...turns].reverse().find((t) => t.userPrompt)?.userPrompt ??
      (leadAttribution === 'CAREER_QUIZ'
        ? `3-Step Course Finder (${finderGoal ?? 'General'} / ${finderQual ?? 'Learner'} / ${finderMode})`
        : 'Empower AI Career Counselor widget chat');

    const enquirySourceParam =
      leadAttribution === 'CAREER_QUIZ'
        ? 'career-assessment'
        : 'ai-career-counselor';

    setLeadSubmitting(true);
    const apiResult = await submitCareerQuizLead({
      fullName: leadName,
      mobile: leadMobile,
      email: leadEmail || undefined,
      recommendedCourseSlug: courseSlug,
      recommendedCourseTitle: courseTitle,
      learningMode: leadMode,
      enquirySource: enquirySourceParam,
      answers: {
        goal: lastQuestion.slice(0, 120),
        mode: leadMode,
        background:
          leadAttribution === 'CAREER_QUIZ'
            ? `3-Step Finder (${finderQual ?? 'General'})`
            : `AI Career Counselor Widget (${language === 'hinglish' ? 'Hinglish' : 'English'})`,
      },
      consentAccepted: leadConsent,
      websiteHoneypot: leadHoneypot,
    });

    if (!apiResult.ok) {
      setLeadSubmitting(false);
      const firstErr = apiResult.errors
        ? Object.values(apiResult.errors)[0]
        : null;
      setLeadError(firstErr ?? apiResult.notice);
      return;
    }

    let finalRef = apiResult.enquiryRef ?? '';
    if (apiResult.mode !== 'backend_accepted') {
      const localCapture = devPreviewStore.captureAiCareerCounselorLead({
        fullName: leadName,
        mobile: leadMobile,
        email: leadEmail || undefined,
        recommendedCourseSlug: courseSlug,
        recommendedCourseTitle: courseTitle,
        learningMode: leadMode,
        language,
        conversationSummary: lastQuestion,
        consentAccepted: leadConsent,
        sourceOverride: leadAttribution,
      });
      if (!localCapture.ok) {
        setLeadSubmitting(false);
        setLeadError(localCapture.error ?? 'Could not save callback request.');
        return;
      }
      finalRef = localCapture.enquiryRef ?? finalRef;
      setGuardrailSnapshot(devPreviewStore.getAiGuardrailStatus());
    }

    const sourceLabel =
      leadAttribution === 'CAREER_QUIZ' ? 'Career Quiz' : 'AI Career Counselor';
    setLeadSubmitting(false);
    setLeadSuccess({
      enquiryRef: finalRef || 'EE-CRM-SAVED',
      sourceLabel,
      notice:
        language === 'hinglish'
          ? `Dhanyavaad! Aapki callback request "${courseTitle}" ke liye "${sourceLabel}" source ke saath CRM mein save ho gayi hai.`
          : `Thank you! Your opt-in callback request for "${courseTitle}" has been logged in the Admissions CRM under "${sourceLabel}".`,
    });
  };

  const humanHelpUrl = getOfficialWhatsAppQuickConnectUrl(
    activeCourseForEnroll
      ? `Namaste Empower Educare Counseling Desk, I was chatting with Empower AI Career Counselor about "${activeCourseForEnroll.name}" and would like human counselor guidance.`
      : 'Namaste Empower Educare Counseling Desk, I need human counselor help regarding courses, fees, and Varanasi/Online batches.'
  );

  return (
    <div className="no-print fixed bottom-20 right-5 z-50 flex flex-col items-end">
      {/* Interactive Chat Widget Drawer */}
      {isOpen && (
        <section
          role="dialog"
          aria-label="Empower AI Career Counselor"
          data-testid="empower-ai-counselor-widget"
          className="mb-3 flex w-[calc(100vw-2rem)] sm:w-[416px] max-h-[min(78vh,640px)] flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl"
        >
          {/* Tri-Accent Empower Brand Ribbon (Orange · Yellow · Green) */}
          <div className="flex h-1.5 w-full shrink-0" aria-hidden="true">
            <div className="flex-1 bg-[#F97316]" />
            <div className="flex-1 bg-[#EAB308]" />
            <div className="flex-1 bg-[#15803D]" />
          </div>

          {/* Navy Brand Header */}
          <header className="shrink-0 bg-[#0B1F3A] px-4 py-3 text-white">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F97316] text-white">
                    <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold tracking-tight text-white">
                      Empower AI Career Counselor
                    </h2>
                    <p className="truncate text-[11px] text-slate-300">
                      English / Hinglish · 20 Verified Courses · Est. 2003
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div
                  role="group"
                  aria-label="Counselor language"
                  className="inline-flex rounded-md border border-white/20 bg-[#132E52] p-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => setLanguage('en')}
                    className={`rounded px-2 py-0.5 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      language === 'en'
                        ? 'bg-[#EAB308] text-[#0B1F3A]'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('hinglish')}
                    className={`rounded px-2 py-0.5 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      language === 'hinglish'
                        ? 'bg-[#EAB308] text-[#0B1F3A]'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    Hinglish
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close Empower AI Career Counselor"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Segmented Mode Switcher */}
            <div
              role="tablist"
              aria-label="Counselor tools"
              className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg bg-[#132E52] p-1 text-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'chat'}
                onClick={() => setActiveTab('chat')}
                className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'chat'
                    ? 'bg-white text-[#0B1F3A]'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                <span>Chat</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'finder'}
                onClick={() => setActiveTab('finder')}
                className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'finder'
                    ? 'bg-white text-[#0B1F3A]'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                <Compass className="h-3.5 w-3.5 shrink-0" />
                <span>3-Step Finder</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'callback'}
                onClick={() => setActiveTab('callback')}
                className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'callback'
                    ? 'bg-white text-[#0B1F3A]'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                <span>Callback</span>
              </button>
            </div>
          </header>

          {/* TAB 1: CONVERSATIONAL COUNSELOR + 20 QUICK-QUESTION PILLS */}
          {activeTab === 'chat' && (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Scrollable Quick-Question Pills Bar (All 20 Student Topics) */}
              <div className="shrink-0 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#334155]">
                    {language === 'hinglish'
                      ? '20 Quick Sawal (Swipe / Tap Karein)'
                      : '20 Quick Topics (Scroll or Tap)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllPills((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#174A85] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span>{showAllPills ? 'Compact Row' : 'View All 20'}</span>
                    {showAllPills ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                </div>

                <div
                  data-testid="counselor-quick-pills"
                  className={
                    showAllPills
                      ? 'flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-0.5'
                      : 'flex gap-1.5 overflow-x-auto pb-1'
                  }
                >
                  {COUNSELOR_QUICK_PILLS.map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      disabled={!isPublicAiEnabled || remainingTurns === 0}
                      onClick={() =>
                        handleAsk(
                          language === 'hinglish'
                            ? pill.promptHinglish
                            : pill.promptEn
                        )
                      }
                      className="shrink-0 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] transition-colors hover:border-[#F97316] hover:bg-[#FFF7ED] hover:text-[#9A3412] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Guardrail Pause / Limit Banner */}
              {(!isPublicAiEnabled || remainingTurns === 0) && (
                <div
                  role="alert"
                  className="mx-3 mt-2.5 shrink-0 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950"
                >
                  <p className="flex items-center gap-1.5 font-bold">
                    <AlertCircle className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                    <span>
                      {!isPublicAiEnabled
                        ? 'AI Career Counselor Paused by Admin Settings'
                        : 'Session Question Limit Reached'}
                    </span>
                  </p>
                  <p className="mt-0.5 leading-snug">
                    You can still use the 3-Step Course Finder, request a
                    counselor Callback, or tap Human Help on WhatsApp (
                    {BRAND_CONTACT.primaryWhatsApp.display}).
                  </p>
                </div>
              )}

              {/* Scrollable Conversation Thread */}
              <div
                ref={chatScrollRef}
                data-testid="counselor-chat-thread"
                className="flex-1 space-y-3 overflow-y-auto px-3 py-3 bg-white"
              >
                {turns.map((turn, index) => {
                  const isLatest = index === turns.length - 1;
                  return (
                    <div key={turn.id} className="space-y-2.5">
                      {turn.userPrompt && (
                        <div className="flex justify-end">
                          <div className="max-w-[85%] rounded-xl rounded-tr-xs bg-[#0B1F3A] px-3 py-2 text-xs leading-relaxed text-white">
                            {turn.userPrompt}
                          </div>
                        </div>
                      )}

                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5">
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-[#0B1F3A]">
                            {turn.reply.headline}
                          </p>
                          <p className="text-xs leading-relaxed text-[#334155]">
                            {turn.reply.answerText}
                          </p>
                        </div>

                        {turn.reply.bulletPoints.length > 0 && (
                          <ul className="space-y-1 pl-4 list-disc text-[11px] leading-relaxed text-[#1E293B]">
                            {turn.reply.bulletPoints.map((pt, idx) => (
                              <li key={`${turn.id}-pt-${idx}`}>{pt}</li>
                            ))}
                          </ul>
                        )}

                        {/* Verified Recommended Course Mini-Cards */}
                        {turn.reply.recommendedCourses.length > 0 && (
                          <div className="space-y-1.5 pt-0.5">
                            {turn.reply.recommendedCourses
                              .slice(0, 3)
                              .map((course) => {
                                const fee =
                                  hasVerifiedCommercialInfo(course) &&
                                  course.commercial.onlineCourseFeeInr !== null
                                    ? formatInr(
                                        course.commercial.onlineCourseFeeInr
                                      )
                                    : null;
                                const dur = formatDuration(
                                  course.academic.durationMonths
                                );
                                return (
                                  <div
                                    key={course.id}
                                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-bold text-[#0B1F3A]">
                                        {course.name}
                                      </p>
                                      <p className="text-[11px] text-[#475569] font-mono tabular-nums">
                                        {fee ?? 'Verified fee'} ·{' '}
                                        {dur ?? 'Structured'}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleOpenCourse(course.slug)
                                        }
                                        className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#EFF6FF] cursor-pointer whitespace-nowrap"
                                      >
                                        View
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleEnrollAction(
                                            course.slug,
                                            undefined,
                                            'ai-career-counselor'
                                          )
                                        }
                                        className="rounded bg-[#F97316] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#EA580C] cursor-pointer whitespace-nowrap"
                                      >
                                        Enroll
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        )}

                        {turn.reply.actionLink && (
                          <div className="pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false);
                                navigate(turn.reply.actionLink!.path);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#174A85] hover:underline cursor-pointer"
                            >
                              <span>{turn.reply.actionLink.label}</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        )}

                        {/* Dynamic Contextual Follow-Up Chips (2–3 after every answer) */}
                        {isLatest && turn.reply.suggestedFollowUps.length > 0 && (
                          <div
                            data-testid="counselor-followup-chips"
                            className="border-t border-[#E2E8F0] pt-2 space-y-1.5"
                          >
                            <p className="text-[10px] font-semibold text-[#64748B]">
                              {language === 'hinglish'
                                ? 'Agle Sawal (Tap karein):'
                                : 'Suggested Follow-ups:'}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {turn.reply.suggestedFollowUps
                                .slice(0, 3)
                                .map((q) => (
                                  <button
                                    key={q}
                                    type="button"
                                    disabled={
                                      !isPublicAiEnabled || remainingTurns === 0
                                    }
                                    onClick={() => handleAsk(q)}
                                    className="text-left rounded-md border border-[#174A85]/25 bg-white px-2 py-1 text-[11px] font-medium text-[#174A85] hover:bg-[#EFF6FF] hover:border-[#174A85] disabled:opacity-50 cursor-pointer"
                                  >
                                    {q}
                                  </button>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Composer */}
              <form
                onSubmit={handlePromptSubmit}
                className="shrink-0 border-t border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 space-y-1.5"
                noValidate
              >
                {promptError && (
                  <p
                    role="alert"
                    className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700"
                  >
                    {promptError}
                  </p>
                )}
                <div className="flex items-center gap-1.5">
                  <label htmlFor="widget-counselor-input" className="sr-only">
                    Ask Empower AI Career Counselor
                  </label>
                  <input
                    id="widget-counselor-input"
                    type="text"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    disabled={!isPublicAiEnabled || remainingTurns === 0}
                    maxLength={guardrailSnapshot.config.maxPromptChars}
                    placeholder={
                      language === 'hinglish'
                        ? 'Sawal likhein (English / हिंदी / Hinglish)...'
                        : 'Ask in English, Hindi (हिंदी), or Hinglish...'
                    }
                    className="min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1F3A] placeholder:text-[#64748B] focus:border-[#174A85] focus:outline-none disabled:bg-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={
                      !isPublicAiEnabled ||
                      remainingTurns === 0 ||
                      !promptInput.trim()
                    }
                    aria-label="Send question"
                    className="inline-flex h-8 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B1F3A] text-white hover:bg-[#174A85] disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#64748B] tabular-nums">
                  <span>Catalogue-grounded · ₹0 external API</span>
                  <span>
                    Prompts left: {remainingTurns}/
                    {guardrailSnapshot.config.maxPublicSessionTurns}
                  </span>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: INTERACTIVE 3-STEP COURSE FINDER (GOAL -> QUALIFICATION -> MODE) */}
          {activeTab === 'finder' && (
            <div
              data-testid="counselor-3step-finder"
              className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5 bg-white"
            >
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                <p className="text-xs font-bold text-[#0B1F3A]">
                  3-Step Course Finder · Step {Math.min(finderStep, 3)} of 3
                </p>
                {finderStep > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFinderStep(1);
                      setFinderGoal(null);
                      setFinderQual(null);
                    }}
                    className="text-[11px] font-semibold text-[#174A85] hover:underline cursor-pointer"
                  >
                    Start Over
                  </button>
                )}
              </div>

              {finderStep === 1 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#334155]">
                    {language === 'hinglish'
                      ? '1. Aapka main career goal kya hai?'
                      : '1. What is your primary learning or career goal?'}
                  </p>
                  <div className="space-y-2">
                    {FINDER_GOAL_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFinderGoal(opt.id);
                          setFinderStep(2);
                        }}
                        className="w-full text-left rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 hover:border-[#F97316] hover:bg-[#FFF7ED] transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-bold text-[#0B1F3A]">
                          {language === 'hinglish' ? opt.labelHi : opt.labelEn}
                        </p>
                        <p className="text-[11px] text-[#475569] mt-0.5">
                          {opt.detailEn}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {finderStep === 2 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#334155]">
                    {language === 'hinglish'
                      ? '2. Aapki current qualification ya background kya hai?'
                      : '2. What is your current qualification or background?'}
                  </p>
                  <div className="space-y-2">
                    {FINDER_QUAL_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFinderQual(opt.id);
                          setFinderStep(3);
                        }}
                        className="w-full text-left rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 hover:border-[#F97316] hover:bg-[#FFF7ED] transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-bold text-[#0B1F3A]">
                          {language === 'hinglish' ? opt.labelHi : opt.labelEn}
                        </p>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFinderStep(1)}
                    className="text-[11px] font-semibold text-[#475569] hover:text-[#0B1F3A] cursor-pointer"
                  >
                    ← Back to Goal
                  </button>
                </div>
              )}

              {finderStep === 3 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#334155]">
                    {language === 'hinglish'
                      ? '3. Aap kis learning mode ko prefer karenge?'
                      : '3. Which learning mode do you prefer?'}
                  </p>
                  <div className="space-y-2">
                    {FINDER_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFinderMode(opt.id);
                          setLeadMode(opt.id);
                          setFinderStep(4);
                        }}
                        className="w-full text-left rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 hover:border-[#15803D] hover:bg-emerald-50 transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-bold text-[#0B1F3A]">
                          {opt.labelEn}
                        </p>
                        <p className="text-[11px] text-[#475569] mt-0.5">
                          {opt.subEn}
                        </p>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFinderStep(2)}
                    className="text-[11px] font-semibold text-[#475569] hover:text-[#0B1F3A] cursor-pointer"
                  >
                    ← Back to Qualification
                  </button>
                </div>
              )}

              {finderStep === 4 && finderResult && (
                <div
                  data-testid="finder-recommendation-results"
                  className="space-y-3"
                >
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 space-y-1">
                    <p className="text-xs font-bold text-[#0B1F3A]">
                      {finderResult.summaryHeadline}
                    </p>
                    <p className="text-[11px] leading-relaxed text-[#334155]">
                      {finderResult.summaryText}
                    </p>
                    <p className="text-[11px] font-medium text-[#15803D] pt-0.5">
                      {finderResult.modeGuidance}
                    </p>
                  </div>

                  <div className="space-y-2">
                    {finderResult.recommendedCourses.map((course) => {
                      const fee =
                        hasVerifiedCommercialInfo(course) &&
                        course.commercial.onlineCourseFeeInr !== null
                          ? formatInr(course.commercial.onlineCourseFeeInr)
                          : null;
                      const dur = formatDuration(course.academic.durationMonths);
                      return (
                        <div
                          key={course.id}
                          className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 space-y-2"
                        >
                          <div>
                            <p className="text-xs font-bold text-[#0B1F3A]">
                              {course.name}
                            </p>
                            <p className="text-[11px] text-[#475569] font-mono tabular-nums mt-0.5">
                              Verified Online Fee: {fee ?? 'Confirm at desk'} ·
                              Duration: {dur ?? 'Structured'}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenCourse(course.slug)}
                              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#EFF6FF] cursor-pointer"
                            >
                              View Syllabus
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleEnrollAction(
                                  course.slug,
                                  finderMode,
                                  'career-assessment'
                                )
                              }
                              className="rounded bg-[#F97316] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#EA580C] cursor-pointer"
                            >
                              Enroll Now
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (finderResult.recommendedCourses[0]) {
                        setLeadCourseSlug(
                          finderResult.recommendedCourses[0].slug
                        );
                      }
                      setLeadMode(finderMode);
                      setLeadAttribution('CAREER_QUIZ');
                      setLeadSuccess(null);
                      setActiveTab('callback');
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-2 text-xs font-bold text-white hover:bg-[#174A85] cursor-pointer"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    <span>Request Free Counseling for These Matches</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CONSENT-BASED CALLBACK FORM (CRM ATTRIBUTION) */}
          {activeTab === 'callback' && (
            <div className="flex-1 overflow-y-auto px-4 py-3.5 bg-white">
              {leadSuccess ? (
                <div
                  aria-live="polite"
                  data-testid="widget-callback-success"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-emerald-950">
                        Callback Logged ({leadSuccess.sourceLabel})
                      </p>
                      <p className="text-[11px] leading-relaxed text-emerald-900">
                        {leadSuccess.notice}
                      </p>
                      <p className="text-[11px] font-semibold text-[#0B1F3A]">
                        Ref:{' '}
                        <span className="font-mono bg-white border border-emerald-200 px-1.5 py-0.5 rounded">
                          {leadSuccess.enquiryRef}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLeadSuccess(null);
                      setLeadName('');
                      setLeadMobile('');
                      setLeadEmail('');
                      setLeadConsent(false);
                    }}
                    className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1 text-[11px] font-semibold text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Submit Another Request
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleLeadSubmit}
                  className="space-y-2.5"
                  noValidate
                >
                  <div>
                    <p className="text-xs font-bold text-[#0B1F3A]">
                      Free Academic Counselor Callback
                    </p>
                    <p className="text-[11px] text-[#475569] mt-0.5">
                      Opt in below to log your enquiry under{' '}
                      <span className="font-semibold text-[#174A85]">
                        {leadAttribution === 'CAREER_QUIZ'
                          ? 'Career Quiz'
                          : 'AI Career Counselor'}
                      </span>{' '}
                      in our central Varanasi Admissions CRM.
                    </p>
                  </div>

                  {/* Honeypot */}
                  <div className="sr-only" aria-hidden="true">
                    <label htmlFor="widget-cb-hp">Website</label>
                    <input
                      id="widget-cb-hp"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={leadHoneypot}
                      onChange={(e) => setLeadHoneypot(e.target.value)}
                    />
                  </div>

                  {leadError && (
                    <p
                      role="alert"
                      className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700"
                    >
                      {leadError}
                    </p>
                  )}

                  <div>
                    <label
                      htmlFor="widget-lead-name"
                      className="block text-[11px] font-semibold text-[#0B1F3A] mb-1"
                    >
                      Full Name *
                    </label>
                    <input
                      id="widget-lead-name"
                      type="text"
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="widget-lead-mobile"
                        className="block text-[11px] font-semibold text-[#0B1F3A] mb-1"
                      >
                        10-Digit Mobile *
                      </label>
                      <input
                        id="widget-lead-mobile"
                        type="tel"
                        value={leadMobile}
                        onChange={(e) => setLeadMobile(e.target.value)}
                        placeholder="9876543210"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="widget-lead-email"
                        className="block text-[11px] font-semibold text-[#0B1F3A] mb-1"
                      >
                        Email (Optional)
                      </label>
                      <input
                        id="widget-lead-email"
                        type="email"
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="widget-lead-course"
                        className="block text-[11px] font-semibold text-[#0B1F3A] mb-1"
                      >
                        Interested Course
                      </label>
                      <select
                        id="widget-lead-course"
                        value={leadCourseSlug}
                        onChange={(e) => setLeadCourseSlug(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs text-[#0B1F3A]"
                      >
                        {publicCourses.map((c) => (
                          <option key={c.id} value={c.slug}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="widget-lead-mode"
                        className="block text-[11px] font-semibold text-[#0B1F3A] mb-1"
                      >
                        Preferred Mode
                      </label>
                      <select
                        id="widget-lead-mode"
                        value={leadMode}
                        onChange={(e) =>
                          setLeadMode(e.target.value as LearningMode)
                        }
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs text-[#0B1F3A]"
                      >
                        <option value="Online">Online (LMS)</option>
                        <option value="Classroom">Varanasi Classroom</option>
                        <option value="Hybrid">Hybrid</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-start gap-2 text-[11px] leading-snug text-[#1E293B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={leadConsent}
                      onChange={(e) => setLeadConsent(e.target.checked)}
                      className="mt-0.5 accent-[#174A85]"
                    />
                    <span>
                      I consent to Empower Educare contacting me by
                      phone/WhatsApp regarding my course enquiry. *
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={leadSubmitting}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F97316] px-3 py-2 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
                  >
                    <span>
                      {leadSubmitting
                        ? 'Submitting Callback…'
                        : 'Request Free Counselor Callback'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Persistent Footer: Human Help + Enroll + Mandatory Disclaimer */}
          <footer className="shrink-0 border-t border-[#E2E8F0] bg-[#0B1F3A] px-3 py-2.5 text-white space-y-2">
            <div className="flex items-center gap-2">
              <a
                href={humanHelpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#166534] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Human Help</span>
              </a>
              <button
                type="button"
                onClick={() => handleEnrollAction()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F97316] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#EA580C] transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Enroll</span>
              </button>
            </div>
            <p
              data-testid="widget-bottom-disclaimer"
              className="text-center text-[10px] leading-tight text-slate-300"
            >
              {AI_WIDGET_BOTTOM_DISCLAIMER}
            </p>
          </footer>
        </section>
      )}

      {/* Floating Launcher Button (Navy Blue + Orange/Yellow Accent) */}
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-label={
          isOpen
            ? 'Minimize Empower AI Career Counselor'
            : 'Open Empower AI Career Counselor'
        }
        data-testid="empower-ai-counselor-launcher"
        className="inline-flex items-center gap-2 rounded-full bg-[#0B1F3A] px-4 py-3 text-sm font-bold text-white shadow-lg ring-2 ring-[#EAB308]/80 transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#174A85] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316] cursor-pointer whitespace-nowrap shrink-0"
      >
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#F97316] text-white shrink-0">
          {isOpen ? (
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </span>
        <span>AI Career Counselor</span>
      </button>
    </div>
  );
}

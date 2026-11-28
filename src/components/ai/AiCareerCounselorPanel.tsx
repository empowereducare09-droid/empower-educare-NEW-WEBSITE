import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  GitCompare,
  Languages,
  MessageSquare,
  PhoneCall,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { devPreviewStore } from '../../admin/services/devPreviewData';
import {
  AI_CAREER_NON_GUARANTEE_NOTICE,
  buildCourseComparisonMatrix,
  detectHinglishInput,
  generateCareerCounselorReply,
  sanitizeAiPrompt,
  type AiLanguagePreference,
  type CareerCounselorReply,
} from '../../services/aiGuidanceEngine';
import {
  formatDuration,
  formatInr,
  hasVerifiedCommercialInfo,
  listPublicCourses,
} from '../../services/courseService';
import { submitCareerQuizLead } from '../../services/enquiryService';
import type { LearningMode } from '../../types';

export interface AiCareerCounselorPanelProps {
  readonly onSelectCourse: (slug: string) => void;
  readonly onEnquireCourse: (slug: string, sourceNote: string) => void;
  readonly compact?: boolean;
}

type CounselorTab = 'chat' | 'compare' | 'callback';

interface ChatTurn {
  readonly id: string;
  readonly userPrompt: string;
  readonly reply: CareerCounselorReply;
}

const STARTER_PROMPTS: Record<AiLanguagePreference, readonly string[]> = {
  en: [
    'Which TallyPrime & GST course is best after B.Com?',
    'Compare TallyPrime Ultimate vs Advanced Excel',
    'Best beginner computer course for government exam prep?',
    'Which course helps with Spoken English & career clarity?',
  ],
  hinglish: [
    'B.Com ke baad TallyPrime aur GST ke liye kaunsa course best hai?',
    'ADFA aur CAE mein kya antar hai? Compare karein',
    '12th pass student ke liye CCC ya ADCA mein kaunsa sahi rahega?',
    'Job ke liye Advanced Excel aur Spoken English seekhna hai',
  ],
};

export function AiCareerCounselorPanel({
  onSelectCourse,
  onEnquireCourse,
  compact = false,
}: AiCareerCounselorPanelProps) {
  const publicCourses = useMemo(() => listPublicCourses(), []);
  const [activeTab, setActiveTab] = useState<CounselorTab>('chat');
  const [language, setLanguage] = useState<AiLanguagePreference>('en');
  const [promptInput, setPromptInput] = useState('');
  const [promptError, setPromptError] = useState<string | null>(null);
  const [guardrailSnapshot, setGuardrailSnapshot] = useState(() =>
    devPreviewStore.getAiGuardrailStatus()
  );

  const initialReply = useMemo(
    () =>
      generateCareerCounselorReply({
        prompt: 'Welcome guidance overview',
        preferredLanguage: 'en',
        publicCourses,
      }),
    [publicCourses]
  );

  const [turns, setTurns] = useState<readonly ChatTurn[]>([
    {
      id: 'welcome-turn',
      userPrompt: '',
      reply: initialReply,
    },
  ]);

  // Course comparison selector (2 to 3 courses)
  const defaultCompareSlugs = useMemo(() => {
    const preferred = ['tallyprime-ultimate', 'cae', 'advanced-excel'];
    const valid = preferred.filter((slug) =>
      publicCourses.some((c) => c.slug === slug)
    );
    if (valid.length >= 2) return valid.slice(0, 2);
    return publicCourses.slice(0, 2).map((c) => c.slug);
  }, [publicCourses]);

  const [compareSlugs, setCompareSlugs] =
    useState<readonly string[]>(defaultCompareSlugs);

  const comparisonMatrix = useMemo(
    () => buildCourseComparisonMatrix(compareSlugs, publicCourses),
    [compareSlugs, publicCourses]
  );

  // Consent-based lead capture form
  const latestReply = turns[turns.length - 1]?.reply ?? initialReply;
  const primaryRecommended =
    latestReply.recommendedCourses[0] ?? publicCourses[0] ?? null;

  const [leadName, setLeadName] = useState('');
  const [leadMobile, setLeadMobile] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadCourseSlug, setLeadCourseSlug] = useState(
    primaryRecommended?.slug ?? ''
  );
  const [leadMode, setLeadMode] = useState<LearningMode>('Online');
  const [leadConsent, setLeadConsent] = useState(false);
  const [leadHoneypot, setLeadHoneypot] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSuccess, setLeadSuccess] = useState<{
    readonly enquiryRef: string;
    readonly notice: string;
  } | null>(null);

  const remainingTurns = Math.max(
    0,
    guardrailSnapshot.config.maxPublicSessionTurns -
      guardrailSnapshot.publicSessionTurnsUsed
  );
  const isPublicAiEnabled =
    guardrailSnapshot.config.publicCareerCounselorEnabled;

  const handleAsk = (rawText: string) => {
    setPromptError(null);
    const sanitized = sanitizeAiPrompt(
      rawText,
      guardrailSnapshot.config.maxPromptChars
    );
    if (!sanitized.ok) {
      setPromptError(sanitized.error ?? 'Invalid prompt.');
      return;
    }

    const quota = devPreviewStore.consumeAiQuota('PUBLIC_CAREER');
    setGuardrailSnapshot(quota.snapshot);
    if (!quota.allowed) {
      setPromptError(
        quota.reason ?? 'AI Career Counselor quota reached for this session.'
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
      selectedCompareSlugs: compareSlugs,
    });

    setTurns((prev) => [
      ...prev,
      {
        id: `turn-${Date.now()}-${prev.length}`,
        userPrompt: sanitized.cleaned,
        reply,
      },
    ]);

    if (reply.recommendedCourses[0]) {
      setLeadCourseSlug(reply.recommendedCourses[0].slug);
    }
    if (reply.comparisonItems.length >= 2) {
      setCompareSlugs(reply.comparisonItems.slice(0, 3).map((i) => i.slug));
    }
    setPromptInput('');
  };

  const handlePromptSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleAsk(promptInput);
  };

  const toggleCompareSlug = (slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) {
        if (prev.length <= 1) return prev;
        return prev.filter((s) => s !== slug);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), slug];
      }
      return [...prev, slug];
    });
  };

  const handleLeadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLeadError(null);

    if (leadHoneypot.trim()) {
      return;
    }
    if (!leadConsent) {
      setLeadError(
        language === 'hinglish'
          ? 'Callback request bhejne ke liye aapki explicit consent checkbox par tick zaroori hai.'
          : 'Please tick the consent checkbox before submitting your callback request.'
      );
      return;
    }

    const chosenCourse =
      publicCourses.find((c) => c.slug === leadCourseSlug) ??
      primaryRecommended;
    const courseSlug = chosenCourse?.slug ?? 'general-career-guidance';
    const courseTitle = chosenCourse?.name ?? 'General Career Guidance';
    const lastUserQuestion =
      [...turns].reverse().find((t) => t.userPrompt)?.userPrompt ??
      'AI Career Counselor consultation';

    setLeadSubmitting(true);
    const apiResult = await submitCareerQuizLead({
      fullName: leadName,
      mobile: leadMobile,
      email: leadEmail || undefined,
      recommendedCourseSlug: courseSlug,
      recommendedCourseTitle: courseTitle,
      learningMode: leadMode,
      enquirySource: 'ai-career-counselor',
      answers: {
        goal: lastUserQuestion.slice(0, 120),
        mode: leadMode,
        background: `AI Career Counselor (${language === 'hinglish' ? 'Hinglish' : 'English'})`,
      },
      consentAccepted: leadConsent,
      websiteHoneypot: leadHoneypot,
    });

    if (!apiResult.ok) {
      setLeadSubmitting(false);
      const firstFieldError = apiResult.errors
        ? Object.values(apiResult.errors)[0]
        : null;
      setLeadError(firstFieldError ?? apiResult.notice);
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
        conversationSummary: lastUserQuestion,
        consentAccepted: leadConsent,
      });
      if (!localCapture.ok) {
        setLeadSubmitting(false);
        setLeadError(localCapture.error ?? 'Unable to record callback request.');
        return;
      }
      finalRef = localCapture.enquiryRef ?? finalRef;
      setGuardrailSnapshot(devPreviewStore.getAiGuardrailStatus());
    }

    setLeadSubmitting(false);
    setLeadSuccess({
      enquiryRef: finalRef || 'AI-CRM-RECORDED',
      notice:
        language === 'hinglish'
          ? `Dhanyavaad! Aapki request "${courseTitle}" ke liye AI Career Counselor source ke saath Central Admissions CRM mein save ho gayi hai.`
          : `Thank you! Your consent-based callback request for "${courseTitle}" has been attributed to AI Career Counselor in the central Admissions CRM.`,
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Bar: Language Toggle + Tabs + Cost/Rate Guardrail Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
        <div
          role="tablist"
          aria-label="AI Career Counselor sections"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chat'}
            onClick={() => setActiveTab('chat')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#334155] hover:bg-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>AI Counselor Chat</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'compare'}
            onClick={() => setActiveTab('compare')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'compare'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#334155] hover:bg-white'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            <span>Compare Courses ({comparisonMatrix.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'callback'}
            onClick={() => setActiveTab('callback')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'callback'
                ? 'bg-[#0B1F3A] text-white'
                : 'text-[#334155] hover:bg-white'
            }`}
          >
            <PhoneCall className="h-3.5 w-3.5" />
            <span>Counselor Callback</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            aria-label="Language preference"
            className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white p-0.5 text-xs"
          >
            <Languages className="ml-2 mr-1 h-3.5 w-3.5 text-[#174A85]" />
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded px-2.5 py-1 font-semibold cursor-pointer ${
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
              className={`rounded px-2.5 py-1 font-semibold cursor-pointer ${
                language === 'hinglish'
                  ? 'bg-[#174A85] text-white'
                  : 'text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              Hinglish
            </button>
          </div>

          <span className="font-mono text-[11px] text-[#475569] tabular-nums border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 rounded-md">
            Session Prompts Left: {remainingTurns}/
            {guardrailSnapshot.config.maxPublicSessionTurns}
          </span>
        </div>
      </div>

      {/* Permanent Non-Guarantee & Catalogue-Grounded Notice */}
      <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#334155]">
        <ShieldCheck className="h-4 w-4 text-[#174A85] shrink-0 mt-0.5" />
        <p className="leading-relaxed">{AI_CAREER_NON_GUARANTEE_NOTICE}</p>
      </div>

      {/* Feature Paused Guardrail Banner */}
      {!isPublicAiEnabled && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1.5"
        >
          <p className="font-bold flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4 text-amber-700" />
            AI Career Counselor Temporarily Paused
          </p>
          <p className="leading-relaxed">
            Interactive AI replies are currently paused by Empower Educare
            administration. You can still compare official courses side by side
            or submit a consent-based counselor callback request below.
          </p>
        </div>
      )}

      {/* TAB 1: CONVERSATIONAL AI COUNSELOR & PATHWAYS */}
      {activeTab === 'chat' && (
        <div className="space-y-4">
          {/* Quick Starter Prompts */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              {language === 'hinglish'
                ? 'Quick Sawal Chunein (English / Hinglish)'
                : 'Quick Career Questions'}
            </p>
            <div className="flex flex-wrap gap-2">
              {STARTER_PROMPTS[language].map((starter) => (
                <button
                  key={starter}
                  type="button"
                  disabled={!isPublicAiEnabled || remainingTurns === 0}
                  onClick={() => handleAsk(starter)}
                  className="text-left text-xs font-medium px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#102A43] hover:border-[#174A85] hover:bg-[#EFF6FF] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>

          {/* Conversation Thread */}
          <div
            className={`space-y-4 ${
              compact ? 'max-h-[340px] overflow-y-auto pr-1' : ''
            }`}
          >
            {turns.map((turn) => (
              <div key={turn.id} className="space-y-3">
                {turn.userPrompt && (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-xl rounded-tr-xs bg-[#0B1F3A] text-white px-4 py-2.5 text-xs sm:text-sm leading-relaxed">
                      {turn.userPrompt}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 sm:p-5 space-y-4">
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="h-4 w-4 text-[#F97316] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#0B1F3A]">
                        {turn.reply.headline}
                      </p>
                      <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                        {turn.reply.answerText}
                      </p>
                      {turn.reply.bulletPoints.length > 0 && (
                        <ul className="list-disc pl-4 pt-1 space-y-1 text-xs text-[#334155] leading-relaxed">
                          {turn.reply.bulletPoints.map((pt, idx) => (
                            <li key={`${turn.id}-bp-${idx}`}>{pt}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Recommended Verified Courses */}
                  {turn.reply.recommendedCourses.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                        Matched Verified Courses
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {turn.reply.recommendedCourses.map((course) => {
                          const hasFee = hasVerifiedCommercialInfo(course);
                          const feeText = hasFee
                            ? formatInr(course.commercial.onlineCourseFeeInr)
                            : null;
                          const durText = formatDuration(
                            course.academic.durationMonths
                          );
                          return (
                            <div
                              key={course.id}
                              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 flex flex-col justify-between gap-2.5"
                            >
                              <div className="space-y-1">
                                <p className="text-xs sm:text-sm font-bold text-[#0B1F3A]">
                                  {course.name}
                                </p>
                                <p className="text-[11px] text-[#475569] font-mono tabular-nums">
                                  Online Fee:{' '}
                                  {feeText ?? 'Not yet announced'} · Duration:{' '}
                                  {durText ?? 'Not yet announced'}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => onSelectCourse(course.slug)}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-md border border-[#CBD5E1] bg-white text-[#174A85] hover:bg-[#EFF6FF] cursor-pointer"
                                >
                                  View Details
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onEnquireCourse(
                                      course.slug,
                                      'AI Career Counselor (Online)'
                                    )
                                  }
                                  className="px-2.5 py-1 text-xs font-bold rounded-md bg-[#F97316] text-white hover:bg-[#EA580C] cursor-pointer"
                                >
                                  Enquire
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Structured Career Pathway */}
                  {turn.reply.careerPathway.length > 0 && (
                    <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85] flex items-center gap-1.5">
                        <Compass className="h-3.5 w-3.5" />
                        Suggested Learning &amp; Career Pathway
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {turn.reply.careerPathway.map((stage) => (
                          <div
                            key={stage.stage}
                            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1"
                          >
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#F97316]">
                              {stage.stage}
                            </p>
                            <p className="text-xs font-bold text-[#0B1F3A]">
                              {stage.title}
                            </p>
                            <p className="text-[11px] text-[#475569] leading-relaxed">
                              {stage.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Inline Follow-up Actions */}
                  {turn.reply.suggestedFollowUps.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
                      {turn.reply.suggestedFollowUps.map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={!isPublicAiEnabled || remainingTurns === 0}
                          onClick={() => handleAsk(q)}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] text-[#174A85] hover:bg-[#EFF6FF] cursor-pointer disabled:opacity-50"
                        >
                          {q}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setActiveTab('compare')}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-md border border-[#174A85]/30 bg-[#EFF6FF] text-[#174A85] hover:bg-[#DBEAFE] cursor-pointer"
                      >
                        Open Side-by-Side Comparison →
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Prompt Composer */}
          <form onSubmit={handlePromptSubmit} className="space-y-2" noValidate>
            {promptError && (
              <p
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
              >
                {promptError}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <label htmlFor="ai-career-prompt" className="sr-only">
                Ask the AI Career Counselor
              </label>
              <input
                id="ai-career-prompt"
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                disabled={!isPublicAiEnabled || remainingTurns === 0}
                placeholder={
                  language === 'hinglish'
                    ? 'Apna background aur career goal likhein (e.g., B.Com ke baad TallyPrime ya ADFA?)...'
                    : 'Ask about courses, fees, pathways, or comparisons (English or Hinglish)...'
                }
                maxLength={guardrailSnapshot.config.maxPromptChars}
                className="flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#102A43] focus:border-[#174A85] focus:outline-none disabled:bg-slate-100"
              />
              <button
                type="submit"
                disabled={
                  !isPublicAiEnabled ||
                  remainingTurns === 0 ||
                  !promptInput.trim()
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#174A85] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Ask AI Counselor</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
              <span>
                Grounded in Empower Educare’s official course catalogue · Zero
                external paid API calls
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('callback')}
                className="font-semibold text-[#174A85] hover:underline cursor-pointer"
              >
                Prefer speaking to a human counselor? Request Callback →
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: SIDE-BY-SIDE VERIFIED COURSE COMPARISON */}
      {activeTab === 'compare' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#0B1F3A]">
              Select up to 3 verified Empower Educare courses to compare side by
              side:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {publicCourses.slice(0, 12).map((course) => {
                const selected = compareSlugs.includes(course.slug);
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => toggleCompareSlug(course.slug)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#174A85] bg-[#174A85] text-white'
                        : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {course.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#CBD5E1] bg-white">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                  <th className="p-3 font-bold text-[#475569] w-36">
                    Comparison Factor
                  </th>
                  {comparisonMatrix.map((item) => (
                    <th
                      key={item.slug}
                      className="p-3 font-bold text-[#0B1F3A] min-w-[180px]"
                    >
                      {item.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                <tr>
                  <td className="p-3 font-semibold text-[#475569]">Category</td>
                  {comparisonMatrix.map((item) => (
                    <td key={item.slug} className="p-3 text-[#102A43]">
                      {item.categoryLabel}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[#475569]">
                    Online Course Fee
                  </td>
                  {comparisonMatrix.map((item) => (
                    <td
                      key={item.slug}
                      className="p-3 font-mono font-bold tabular-nums text-[#0B1F3A]"
                    >
                      {item.onlineFeeLabel}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[#475569]">
                    Optional Classroom (Separate)
                  </td>
                  {comparisonMatrix.map((item) => (
                    <td key={item.slug} className="p-3 text-[#334155]">
                      {item.classroomLabel}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[#475569]">
                    Academic Duration
                  </td>
                  {comparisonMatrix.map((item) => (
                    <td key={item.slug} className="p-3 text-[#102A43]">
                      {item.durationLabel}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[#475569]">
                    Digital Access
                  </td>
                  {comparisonMatrix.map((item) => (
                    <td key={item.slug} className="p-3 text-[#102A43]">
                      {item.digitalAccessLabel}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-semibold text-[#475569]">
                    Curriculum Modules
                  </td>
                  {comparisonMatrix.map((item) => (
                    <td key={item.slug} className="p-3 text-[#102A43]">
                      {item.modulesLabel}
                    </td>
                  ))}
                </tr>
                <tr className="bg-[#F8FAFC]">
                  <td className="p-3 font-semibold text-[#475569]">Actions</td>
                  {comparisonMatrix.map((item) => (
                    <td key={item.slug} className="p-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectCourse(item.slug)}
                          className="px-2.5 py-1 rounded border border-[#CBD5E1] bg-white text-[#174A85] font-semibold hover:bg-[#EFF6FF] cursor-pointer"
                        >
                          View Course
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLeadCourseSlug(item.slug);
                            setActiveTab('callback');
                          }}
                          className="px-2.5 py-1 rounded bg-[#F97316] text-white font-bold hover:bg-[#EA580C] cursor-pointer"
                        >
                          Request Call
                        </button>
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CONSENT-BASED LEAD CAPTURE (ATTRIBUTED TO AI_CAREER_COUNSELOR) */}
      {activeTab === 'callback' && (
        <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-4">
          {leadSuccess ? (
            <div className="space-y-3" aria-live="polite">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-emerald-900">
                    Counselor Callback Registered (AI Career Counselor CRM
                    Attribution)
                  </p>
                  <p className="text-xs text-[#334155] leading-relaxed">
                    {leadSuccess.notice}
                  </p>
                  <p className="text-xs font-semibold text-[#0B1F3A] pt-1">
                    Reference ID:{' '}
                    <span className="font-mono bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-emerald-800">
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
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] text-[#174A85] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Submit Another Request
              </button>
            </div>
          ) : (
            <form onSubmit={handleLeadSubmit} className="space-y-3.5" noValidate>
              <div>
                <h4 className="text-sm font-bold text-[#0B1F3A]">
                  Consent-Based Academic Counselor Callback
                </h4>
                <p className="text-xs text-[#475569] mt-0.5">
                  Share your details only if you want our Varanasi counseling
                  desk to call you with batch schedules and verified fee plans.
                  Attributed automatically under{' '}
                  <span className="font-semibold text-[#174A85]">
                    AI Career Counselor
                  </span>
                  .
                </p>
              </div>

              {/* Honeypot */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="ai-counselor-hp">Website</label>
                <input
                  id="ai-counselor-hp"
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
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                >
                  {leadError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="ai-lead-name"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    Full Name *
                  </label>
                  <input
                    id="ai-lead-name"
                    type="text"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#102A43]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ai-lead-mobile"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    10-Digit Mobile Number *
                  </label>
                  <input
                    id="ai-lead-mobile"
                    type="tel"
                    value={leadMobile}
                    onChange={(e) => setLeadMobile(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#102A43]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="ai-lead-email"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    Email (Optional)
                  </label>
                  <input
                    id="ai-lead-email"
                    type="email"
                    value={leadEmail}
                    onChange={(e) => setLeadEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#102A43]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ai-lead-course"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    Recommended Course
                  </label>
                  <select
                    id="ai-lead-course"
                    value={leadCourseSlug}
                    onChange={(e) => setLeadCourseSlug(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#102A43]"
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
                    htmlFor="ai-lead-mode"
                    className="block text-xs font-semibold text-[#102A43] mb-1"
                  >
                    Preferred Learning Mode
                  </label>
                  <select
                    id="ai-lead-mode"
                    value={leadMode}
                    onChange={(e) =>
                      setLeadMode(e.target.value as LearningMode)
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#102A43]"
                  >
                    <option value="Online">Online</option>
                    <option value="Classroom">Classroom (Varanasi)</option>
                    <option value="Hybrid">Hybrid (Online + Classroom)</option>
                  </select>
                </div>
              </div>

              <label className="flex items-start gap-2 text-xs text-[#102A43] cursor-pointer">
                <input
                  type="checkbox"
                  checked={leadConsent}
                  onChange={(e) => setLeadConsent(e.target.checked)}
                  className="mt-0.5 accent-[#174A85]"
                />
                <span>
                  I explicitly consent to Empower Educare contacting me by
                  phone/WhatsApp about my selected course and understand that AI
                  guidance does not guarantee admission or placement. *
                </span>
              </label>

              <button
                type="submit"
                disabled={leadSubmitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {leadSubmitting
                    ? 'Registering Callback…'
                    : 'Request Free Counselor Callback'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

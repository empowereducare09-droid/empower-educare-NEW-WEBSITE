import {
  ArrowRight,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileCheck2,
  Globe,
  GraduationCap,
  Headphones,
  HelpCircle,
  KeyRound,
  Layers,
  Lock,
  MapPin,
  MessageCircle,
  PlayCircle,
  Presentation,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { devPreviewStore } from '../admin/services/devPreviewData';
import { getOfficialWhatsAppQuickConnectUrl } from '../config/campusContact';
import {
  BRAND_CONTACT,
  BRAND_LINKS,
  BRAND_METRICS,
  OFFICIAL_WEB_PORTALS,
} from '../data/brandConfig';
import {
  BOOKS_CATALOGUE,
  FREE_TESTS,
  INITIAL_NOTICES,
  INSTITUTIONAL_FAQS,
  JOB_OPENINGS,
  LEGACY_PARTNERS,
  PLACEMENT_STORIES,
} from '../data/records';

interface HubPageProps {
  navigate: (path: string) => void;
  onOpenCareerQuiz?: () => void;
}

// =============================================================================
// 1. FREE ONLINE TESTS & LEARNING HUB (/free-tests, /e-learning)
// =============================================================================

export function FreeTestsHubPage({ navigate, onOpenCareerQuiz }: HubPageProps) {
  const [selectedTestId, setSelectedTestId] = useState<string>(
    FREE_TESTS[0]?.id ?? 'test-gst-tally'
  );
  const [answers, setAnswers] = useState<Record<string, Record<number, number>>>({});
  const [submittedTests, setSubmittedTests] = useState<Record<string, boolean>>({});

  const activeTest =
    FREE_TESTS.find((t) => t.id === selectedTestId) ?? FREE_TESTS[0]!;
  const activeAnswers = answers[activeTest.id] ?? {};
  const isSubmitted = Boolean(submittedTests[activeTest.id]);
  const answeredCount = Object.keys(activeAnswers).length;

  const scoreCount = useMemo(() => {
    return activeTest.questions.reduce((acc, q) => {
      return acc + (activeAnswers[q.id] === q.correctIndex ? 1 : 0);
    }, 0);
  }, [activeAnswers, activeTest]);

  const handleSelectOption = (questionId: number, optionIndex: number) => {
    if (isSubmitted) return;
    setAnswers((prev) => ({
      ...prev,
      [activeTest.id]: {
        ...(prev[activeTest.id] ?? {}),
        [questionId]: optionIndex,
      },
    }));
  };

  const handleSubmitTest = () => {
    setSubmittedTests((prev) => ({ ...prev, [activeTest.id]: true }));
  };

  const handleResetTest = () => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[activeTest.id];
      return next;
    });
    setSubmittedTests((prev) => ({ ...prev, [activeTest.id]: false }));
  };

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>Free Skill Readiness &amp; Practice Assessments · Since 2003</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Free Online Practice Tests &amp; E-Learning Hub
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Test your readiness in TallyPrime, GST, MS Excel, and CCC computer fundamentals with
            instant score feedback and concept explanations—zero registration fee required.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {onOpenCareerQuiz && (
              <button
                type="button"
                onClick={onOpenCareerQuiz}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-orange cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                Start Free Career Assessment
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/career-counselor')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg ee-btn-hero-ghost cursor-pointer whitespace-nowrap"
            >
              AI Career Counselor (English / Hinglish)
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/student-login')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg ee-btn-hero-ghost cursor-pointer whitespace-nowrap"
            >
              Student LMS Login
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/our-books')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg ee-btn-hero-ghost cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              Browse Our e-Books
            </button>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Selector */}
          <aside className="lg:col-span-4 space-y-4">
            <h2 className="text-base font-bold text-[#0B1F3A]">Select Practice Test</h2>
            <div className="space-y-3">
              {FREE_TESTS.map((test) => {
                const selected = test.id === activeTest.id;
                return (
                  <button
                    key={test.id}
                    type="button"
                    onClick={() => setSelectedTestId(test.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] shadow-md'
                        : 'bg-white text-[#0B1F3A] border-[#CBD5E1] hover:border-[#174A85]'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        selected ? 'text-[#F6A45B]' : 'text-[#174A85]'
                      }`}
                    >
                      {test.category} · {test.questions.length} MCQs · {test.durationMinutes} Mins
                    </p>
                    <p className="mt-1 text-sm font-bold leading-snug">{test.title}</p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#0B1F3A]">Official Learning Channels</h3>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Explore free conceptual video lessons and mobile practice tests on our official
                channels.
              </p>
              <div className="flex flex-col gap-2">
                <a
                  href={BRAND_LINKS.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  <span className="inline-flex items-center gap-2">
                    <Youtube className="w-4 h-4 shrink-0" />
                    Official YouTube Channel
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
                <a
                  href={BRAND_LINKS.androidApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between gap-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#174A85] shrink-0" />
                    Android App (Google Play)
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            </div>
          </aside>

          {/* Right Interactive Test Runner */}
          <div className="lg:col-span-8 bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
              <div>
                <p className="text-xs font-semibold text-[#EA580C]">{activeTest.category}</p>
                <h2 className="text-xl font-bold text-[#0B1F3A]">{activeTest.title}</h2>
                <p className="text-xs text-[#64748B] mt-1">{activeTest.description}</p>
              </div>
              <div className="font-mono text-xs font-semibold text-[#174A85] shrink-0 tabular-nums">
                {answeredCount} / {activeTest.questions.length} Answered
              </div>
            </div>

            {isSubmitted && (
              <div className="rounded-xl border border-[#174A85]/25 bg-[#F0F7FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                    Instant Assessment Result
                  </p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
                    {scoreCount} / {activeTest.questions.length} Correct (
                    {Math.round((scoreCount / activeTest.questions.length) * 100)}%)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate(`/courses/${activeTest.recommendedCourseSlug}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ee-btn-orange cursor-pointer"
                  >
                    Recommended Course
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetTest}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retake
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-5">
              {activeTest.questions.map((q, qIdx) => {
                const chosen = activeAnswers[q.id];
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5 space-y-3"
                  >
                    <p className="text-sm font-bold text-[#0B1F3A]">
                      <span className="font-mono text-[#EA580C] mr-2">Q{qIdx + 1}.</span>
                      {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const selected = chosen === optIdx;
                        const isRight = q.correctIndex === optIdx;
                        let btnStyle =
                          'bg-white border-[#CBD5E1] text-[#0B1F3A] hover:border-[#174A85]';
                        if (isSubmitted) {
                          if (isRight) {
                            btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold';
                          } else if (selected && !isRight) {
                            btnStyle = 'bg-rose-50 border-rose-400 text-rose-900';
                          }
                        } else if (selected) {
                          btnStyle = 'bg-[#F0F7FF] border-[#174A85] text-[#174A85] font-semibold';
                        }
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={isSubmitted}
                            onClick={() => handleSelectOption(q.id, optIdx)}
                            className={`text-left px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer disabled:cursor-default ${btnStyle}`}
                          >
                            <span className="font-mono font-bold mr-2">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {isSubmitted && (
                      <p className="text-xs text-[#174A85] bg-white border border-[#E2E8F0] rounded-lg px-3 py-2">
                        <strong className="text-[#0B1F3A]">Explanation:</strong> {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {!isSubmitted && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
                <p className="text-xs text-[#64748B]">
                  Select answers above and submit to see your score and explanations.
                </p>
                <button
                  type="button"
                  disabled={answeredCount === 0}
                  onClick={handleSubmitTest}
                  className="px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-orange disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  Check Score &amp; Explanations
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Complete 4-Format Student E-Learning Library Overview */}
        <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#EA580C]">
                Authenticated Student LMS · 4 Study Formats
              </p>
              <h2 className="text-2xl font-bold text-[#0B1F3A]">
                Inside Empower Educare’s E-Learning Library
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] max-w-2xl leading-relaxed">
                Enrolled online and hybrid students unlock structured module-by-module resources
                across four formats inside the Student Learning Portal and official Android App.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/courses')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer whitespace-nowrap"
              >
                Explore 20 Courses
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/admissions')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg ee-btn-outline cursor-pointer whitespace-nowrap"
              >
                Apply for Admission
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: BookOpen,
                title: 'Read-Only E-Books',
                meta: '16 Authored Manuals',
                desc: 'Digital editions of Ashish Verma’s TallyPrime, GST, Accounting, Excel, and CCC books viewable securely inside the LMS.',
              },
              {
                icon: Presentation,
                title: 'Structured PPT Decks',
                meta: 'Module-Wise Slides',
                desc: 'Visual classroom slide decks summarizing accounting rules, GST return steps, Excel formulas, and keyboard shortcuts.',
              },
              {
                icon: PlayCircle,
                title: 'Concept Video Lessons',
                meta: 'Practical Walkthroughs',
                desc: 'Step-by-step screen demonstrations and recorded walkthroughs paired with sequential module assignments.',
              },
              {
                icon: Headphones,
                title: 'Course Topic Audios',
                meta: 'NotebookLM Revision Audio',
                desc: 'On-the-go audio summaries for quick revision of accounting concepts, GST compliance, and interview readiness.',
              },
            ].map((format) => {
              const Icon = format.icon;
              return (
                <div
                  key={format.title}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-2.5"
                >
                  <div className="w-9 h-9 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-[#174A85]">
                    <Icon className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-semibold text-[#EA580C]">{format.meta}</p>
                  <h3 className="text-base font-bold text-[#0B1F3A]">{format.title}</h3>
                  <p className="text-xs text-[#64748B] leading-relaxed">{format.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

// =============================================================================
// 2. PAY FEES ONLINE & RECEIPT DESK (/pay-now)
// =============================================================================

export function PayFeesOnlinePage({ navigate }: HubPageProps) {
  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <CreditCard className="w-4 h-4 shrink-0" />
            <span>Official Fee Desk &amp; Transparent Receipts · Empower Educare</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Pay Fees Online &amp; Verify Official Receipts
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Every Empower Educare fee receipt is issued in our immutable EDU-OS ledger with transparent
            separation between Online Course Fees and Optional Varanasi Classroom Lab Fees.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-7 space-y-4 shadow-xs">
            <h2 className="text-xl font-bold text-[#0B1F3A]">
              How to Pay Course Fees Safely
            </h2>
            <ol className="space-y-3 text-sm text-[#475569]">
              <li className="flex items-start gap-3">
                <span className="font-mono font-bold text-[#EA580C] shrink-0">01.</span>
                <span>
                  Confirm your course name, learning mode (Online / Classroom / Hybrid), and exact
                  fee structure on the official{' '}
                  <button
                    type="button"
                    onClick={() => navigate('/courses')}
                    className="font-semibold text-[#174A85] hover:underline cursor-pointer"
                  >
                    Course Catalogue
                  </button>{' '}
                  or via our Primary Fee Desk on WhatsApp.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono font-bold text-[#EA580C] shrink-0">02.</span>
                <span>
                  Remit fees strictly to the official{' '}
                  <strong className="text-[#0B1F3A]">Empower Educare India Pvt. Ltd.</strong>{' '}
                  institutional account / official UPI handle shared directly by the Varanasi campus
                  office. Always mention your Student Code or Admission Number in the payment remark.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono font-bold text-[#EA580C] shrink-0">03.</span>
                <span>
                  Share the UTR / transaction reference on Primary WhatsApp{' '}
                  <strong className="font-mono text-[#0B1F3A]">
                    {BRAND_CONTACT.primaryWhatsApp.display}
                  </strong>{' '}
                  to receive your official PDF Fee Invoice inside your Student Portal and on WhatsApp.
                </span>
              </li>
            </ol>

            <div className="rounded-xl border border-[#174A85]/20 bg-[#F0F7FF] p-4 space-y-2 text-xs text-[#0B1F3A]">
              <p className="font-bold text-[#174A85]">
                Strict Fee Separation Policy (Master Blueprint Guarantee)
              </p>
              <p className="text-[#475569] leading-relaxed">
                Online Course Fees and Optional Varanasi Classroom/Computer Lab Fees are always billed
                and accounted separately. No hidden lab charges are ever added automatically to
                online enrollments.
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-7 space-y-4 shadow-xs">
            <h3 className="text-lg font-bold text-[#0B1F3A]">
              Already Paid? Access Your Fee Receipts &amp; Installment Schedule
            </h3>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Enrolled students can log in to the Student Learning Portal anytime to check pending
              installments, download paperless PDF Fee Receipts, and verify active LMS access.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/student')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-blue cursor-pointer"
              >
                Open Student Portal &amp; Receipts
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/admissions')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg ee-btn-outline cursor-pointer"
              >
                New Admission Enquiry
              </button>
            </div>
          </div>
        </div>

        <aside className="lg:col-span-5 space-y-5">
          <div
            data-surface="dark"
            className="rounded-2xl bg-gradient-to-br from-[#0B1F3A] to-[#174A85] text-white p-6 sm:p-7 space-y-4 border-t-2 border-[#F97316] shadow-md"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F6A45B]">
              Official Fee Verification Desk
            </p>
            <h2 className="text-xl font-bold text-white">
              Request Official UPI / Bank Details on WhatsApp
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              For installment confirmations, scholarship adjustments, or bank NEFT/RTGS receipts,
              message our accounts desk directly with your name and selected course.
            </p>
            <div className="space-y-1.5 text-xs text-slate-200 pt-1 border-t border-white/15">
              <p>
                <strong className="text-white">Institute Entity:</strong> Empower Educare India Pvt.
                Ltd.
              </p>
              <p>
                <strong className="text-white">Campus Address:</strong> {BRAND_CONTACT.campusArea}
              </p>
              <p>
                <strong className="text-white">Primary Helpline:</strong>{' '}
                <span className="font-mono">{BRAND_CONTACT.primaryWhatsApp.display}</span>
              </p>
            </div>
            <a
              href={getOfficialWhatsAppQuickConnectUrl(
                'Hello Empower Educare Fee Desk, please share official fee payment details and invoice steps for my course.'
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold rounded-lg ee-btn-orange"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              Message Fee Desk on WhatsApp
            </a>
          </div>
        </aside>
      </section>
    </div>
  );
}

// =============================================================================
// 3. BOOKS & E-BOOKS PUBLICATIONS CATALOGUE (/books)
// =============================================================================

export function BooksStorePage({ navigate }: HubPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const categories = ['All', 'TallyPrime', 'Accounting', 'Excel & Office', 'Computer', 'Career'];

  const filteredBooks = useMemo(() => {
    if (selectedCategory === 'All') return BOOKS_CATALOGUE;
    return BOOKS_CATALOGUE.filter((b) => b.category === selectedCategory);
  }, [selectedCategory]);

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Empower Educare Publications · Authored by Ashish Verma</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Authored Study Books &amp; Digital E-Books Store
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Practical accounting, TallyPrime, GST, Excel, CCC, and career manuals written from
            classroom teaching experience in Varanasi since 2003. Enrolled students also access
            course e-books in view-only mode inside the Student LMS.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B1F3A] text-white'
                    : 'bg-white border border-[#CBD5E1] text-[#0B1F3A] hover:border-[#174A85]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredBooks.map((book) => (
            <article
              key={book.id}
              className="bg-white border border-[#CBD5E1] border-t-2 border-t-[#174A85] rounded-xl p-6 flex flex-col justify-between space-y-4 shadow-xs"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#174A85]">
                  <span>{book.category}</span>
                  <span className="font-mono text-[#64748B]">{book.edition}</span>
                </div>
                <h2 className="text-base font-bold text-[#0B1F3A] leading-snug">{book.title}</h2>
                <p className="text-xs font-medium text-[#EA580C]">By {book.author}</p>
                <p className="text-xs text-[#64748B] leading-relaxed">{book.description}</p>
              </div>

              <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg bg-[#F0F7FF] p-2.5">
                    <span className="text-[#64748B] block">Printed Edition</span>
                    <span className="font-mono text-base font-bold tabular-nums text-[#0B1F3A]">
                      ₹{book.printedPrice}/-
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#FFF7ED] p-2.5">
                    <span className="text-[#64748B] block">Digital E-Book</span>
                    <span className="font-mono text-base font-bold tabular-nums text-[#174A85]">
                      ₹{book.digitalPrice}/-
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B]">
                  <span>ISBN: {book.isbn}</span>
                  <span>{book.pages} pages</span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={getOfficialWhatsAppQuickConnectUrl(
                      `Hello Empower Educare Publications, I would like to order "${book.title}" (ISBN ${book.isbn}).`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ee-btn-orange"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Order via WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => navigate('/contact')}
                    className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Bulk Enquiry
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

// =============================================================================
// 4. JOBS, CAREERS & PLACEMENT ASSISTANCE (/jobs, /careers)
// =============================================================================

export function JobsPlacementsPage({ navigate }: HubPageProps) {
  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <Briefcase className="w-4 h-4 shrink-0" />
            <span>Career Readiness &amp; Employer Placement Cell</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Jobs, Career Readiness &amp; Placement Support
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Connecting skill-ready accounting, TallyPrime, GST, and Excel learners with local CA
            firms, trading businesses, and corporate offices across Varanasi and Uttar Pradesh.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-10">
        {/* Honest Master Blueprint Disclaimer */}
        <div className="rounded-xl border border-[#F97316]/35 bg-[#FFF7ED] p-5 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-[#475569] leading-relaxed">
            <strong className="text-[#0B1F3A]">Transparent Placement Policy:</strong> Empower Educare
            provides practical skill readiness, ATS resume training via Career Yatra, and employer
            interview referrals for eligible graduates. We strictly uphold honest career guidance and
            do not make unverified 100% job guarantee claims.
          </div>
        </div>

        {/* Active Job Openings */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold text-[#0B1F3A]">Current Employer Openings</h2>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="text-xs font-semibold text-[#174A85] hover:underline cursor-pointer"
            >
              Employers: Post a Vacancy →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {JOB_OPENINGS.map((job) => (
              <article
                key={job.id}
                className="bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0B1F3A]">{job.title}</h3>
                    <p className="text-xs font-semibold text-[#174A85]">{job.company}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#EA580C] shrink-0">
                    {job.type}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-[#475569]">
                  <p>
                    <strong className="text-[#0B1F3A]">Location:</strong> {job.location}
                  </p>
                  <p>
                    <strong className="text-[#0B1F3A]">Compensation:</strong>{' '}
                    <span className="font-mono tabular-nums">{job.salaryRange}</span>
                  </p>
                  <p className="col-span-2">
                    <strong className="text-[#0B1F3A]">Eligibility:</strong> {job.experience}
                  </p>
                </div>
                <p className="text-xs text-[#64748B]">
                  <strong className="text-[#0B1F3A]">Key Skills:</strong>{' '}
                  {job.requiredSkills.join(' · ')}
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0]">
                  <span className="text-[11px] font-mono text-[#64748B]">
                    Posted {job.postedDate}
                  </span>
                  <a
                    href={getOfficialWhatsAppQuickConnectUrl(
                      `Hello Empower Educare Placement Cell, I would like to apply for "${job.title}" at ${job.company}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold ee-btn-blue"
                  >
                    Apply via Placement Desk
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Alumni Career Outcomes */}
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-[#0B1F3A]">Verified Alumni Outcomes</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLACEMENT_STORIES.map((story) => (
              <article
                key={story.name}
                className="bg-white border border-[#CBD5E1] border-t-2 border-t-[#F97316] rounded-xl p-5 space-y-2.5"
              >
                <p className="text-xs font-semibold text-[#174A85]">{story.course}</p>
                <h3 className="text-base font-bold text-[#0B1F3A]">{story.name}</h3>
                <p className="text-xs font-semibold text-[#0B1F3A]">{story.role}</p>
                <p className="text-xs text-[#64748B] leading-relaxed">{story.beforeAfter}</p>
                <p className="text-xs font-bold text-emerald-700 pt-1">{story.salaryOutcome}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

// =============================================================================
// 5. FRANCHISE & AUTHORIZED PARTNERS (/partners)
// =============================================================================

const PARTNER_DELIVERABLES = [
  'Complete curriculum blueprint across 20 verified Accounting, TallyPrime, Excel, CCC, and AI career programs',
  'White-label print-ready & .docx study material licensing authored by Ashish Verma (restricted B2B entitlement)',
  'Centralized student enrollment codes, sequential module exams, and QR-verifiable certificates',
  'Dedicated partner login gateway, faculty onboarding checklist, and Varanasi headquarters academic guidance',
] as const;

const PARTNER_ONBOARDING_STEPS = [
  {
    step: '01.',
    title: 'Territory & Center Enquiry',
    detail:
      'Submit your city, training lab capacity, and existing institute profile via our Partner Enquiry desk.',
  },
  {
    step: '02.',
    title: 'Director Office Review',
    detail:
      'Academic and computer lab readiness briefing directly with the Empower Educare Varanasi leadership office.',
  },
  {
    step: '03.',
    title: 'Authorization & Center Code',
    detail:
      'Sign the transparent institutional MoU and receive your official Authorized Partner Code and portal credentials.',
  },
  {
    step: '04.',
    title: 'Curriculum & Launch Support',
    detail:
      'Activate white-label study manuals, student registration workflows, online assessments, and QR certification.',
  },
] as const;

export function PartnersFranchisePage({ navigate }: HubPageProps) {
  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <Building2 className="w-4 h-4 shrink-0" />
            <span>Authorized Centers &amp; B2B Academic Partnerships · Since 2003</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            Franchise Opportunity &amp; Authorized Training Partners
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Partner with Empower Educare India Pvt. Ltd. to launch an authorized vocational
            training center or license our white-labeled textbooks, LMS modules, and QR-verifiable
            assessments.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigate('/contact?subject=partner&source=partner-portal')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-orange cursor-pointer whitespace-nowrap"
            >
              Submit Partner Enquiry
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/partner-login')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg ee-btn-hero-ghost cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="w-4 h-4" />
              Partner Portal Login
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact?subject=whitelabel&source=partner-portal')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg ee-btn-hero-ghost cursor-pointer whitespace-nowrap"
            >
              White-Label Books Enquiry
            </button>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              title: 'Authorized Study Center Franchise',
              desc: 'Operate under the Empower Educare academic curriculum with centralized student registration, exam workflows, and QR-verifiable certificates.',
            },
            {
              title: 'White-Label Books & Study Manuals',
              desc: 'Equip your own coaching or computer institute with customized editions of Ashish Verma’s 16 accounting, TallyPrime, Excel, and IT manuals.',
            },
            {
              title: 'Unified Digital & App Support',
              desc: 'Access online assessments, faculty onboarding guidance, and digital resource portals managed through EDU-OS.',
            },
          ].map((pillar) => (
            <div
              key={pillar.title}
              className="bg-white border border-[#CBD5E1] border-t-2 border-t-[#174A85] rounded-xl p-6 space-y-2 shadow-xs"
            >
              <h2 className="text-base font-bold text-[#0B1F3A]">{pillar.title}</h2>
              <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">{pillar.desc}</p>
            </div>
          ))}
        </div>

        {/* Partner Deliverables + 4-Step Onboarding */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-7 flex flex-col justify-between space-y-5 shadow-xs">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#EA580C]">Partner Value Kit</p>
              <h2 className="text-xl font-bold text-[#0B1F3A]">
                What Authorized Centers &amp; B2B Partners Receive
              </h2>
              <ul className="space-y-3 text-xs sm:text-sm text-[#475569]">
                {PARTNER_DELIVERABLES.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/our-books')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#174A85] hover:text-[#EA580C] hover:underline cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Inspect Authored Books Catalogue →
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-7 space-y-5 shadow-xs">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#174A85]">Structured Activation</p>
              <h2 className="text-xl font-bold text-[#0B1F3A]">
                4-Step Partner Center Onboarding Process
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {PARTNER_ONBOARDING_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5"
                >
                  <p className="font-mono text-xs font-bold text-[#EA580C] tabular-nums">
                    Step {item.step}
                  </p>
                  <h3 className="text-sm font-bold text-[#0B1F3A]">{item.title}</h3>
                  <p className="text-xs text-[#64748B] leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#EA580C]">Verified Regional Network</p>
              <h2 className="text-2xl font-bold text-[#0B1F3A]">Authorized Regional Partner Centers</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/verify')}
              className="text-xs font-semibold text-[#174A85] hover:text-[#EA580C] hover:underline cursor-pointer whitespace-nowrap"
            >
              Verify Student &amp; Center Certificates →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {LEGACY_PARTNERS.map((ptr) => (
              <div
                key={ptr.partnerCode}
                className="bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-2 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#174A85]">
                    {ptr.partnerCode}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700">{ptr.status}</span>
                </div>
                <h3 className="text-base font-bold text-[#0B1F3A]">{ptr.centerName}</h3>
                <p className="text-xs text-[#64748B] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  <span>
                    {ptr.city} · Partner since {ptr.joinedYear} · Center Head: {ptr.directorName}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </div>

        <div
          data-surface="dark"
          className="rounded-2xl bg-[#0B1F3A] text-white p-7 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5"
        >
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-white">
              Interested in Opening an Empower Educare Partner Center?
            </h2>
            <p className="text-xs sm:text-sm text-slate-200">
              Speak directly with Founder &amp; Director office in Varanasi for partner eligibility and
              curriculum licensing terms.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/contact?subject=partner&source=partner-portal')}
              className="px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-orange cursor-pointer whitespace-nowrap"
            >
              Submit Partner Enquiry
            </button>
            <a
              href={getOfficialWhatsAppQuickConnectUrl(
                'Hello Empower Educare Director Desk, I would like details regarding Authorized Franchise / Partner Center onboarding.'
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg ee-btn-hero-ghost whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp Partner Desk
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

// =============================================================================
// 6. NOTICES & UPDATES (/updates)
// =============================================================================

const NOTICE_CATEGORIES = [
  'All',
  'New Batch',
  'Scholarship',
  'Exam Notice',
  'Course Offer',
] as const;

export function UpdatesNoticesPage({ navigate }: HubPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [faqQuery, setFaqQuery] = useState('');

  const combinedNotices = useMemo(() => {
    const adminPublicNotices = devPreviewStore
      .listAcademicNotices({ activeOnly: true, pageSize: 50 })
      .items.filter((n) => n.isActive && (n.audience === 'ALL' || n.audience === 'STUDENTS'))
      .map((n) => ({
        id: `adm-${n.id}`,
        title: n.title,
        category: n.priority === 'URGENT' ? 'Exam Notice' : 'New Batch',
        date: n.publishedAt.slice(0, 10),
        summary: n.body,
        ctaLabel: 'Explore Courses',
        ctaRoute: '/courses',
        publishedBy: 'Academic Office · EDU-OS',
      }));

    const existingTitles = new Set(INITIAL_NOTICES.map((n) => n.title.toLowerCase()));
    const merged = [
      ...INITIAL_NOTICES,
      ...adminPublicNotices.filter((n) => !existingTitles.has(n.title.toLowerCase())),
    ];
    return merged;
  }, []);

  const filteredNotices = useMemo(() => {
    if (selectedCategory === 'All') return combinedNotices;
    return combinedNotices.filter((n) => n.category === selectedCategory);
  }, [combinedNotices, selectedCategory]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return INSTITUTIONAL_FAQS;
    return INSTITUTIONAL_FAQS.filter(
      (f) => f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q)
    );
  }, [faqQuery]);

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <Bell className="w-4 h-4 shrink-0" />
            <span>Official Academic Bulletin · Empower Educare Varanasi</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            Official Notices, Batches &amp; Academic Updates
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Stay informed on new online and Varanasi classroom batch start dates, merit tests,
            practical examinations, and revised book editions.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigate('/admissions')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-orange cursor-pointer whitespace-nowrap"
            >
              Apply for New Batch
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/e-learning')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg ee-btn-hero-ghost cursor-pointer whitespace-nowrap"
            >
              Free Practice &amp; Merit Tests
            </button>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-10">
        {/* Interactive Category Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white border border-[#CBD5E1] rounded-xl w-fit">
            {NOTICE_CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-[#475569] hover:text-[#0B1F3A] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
          <p className="text-xs font-mono text-[#64748B] tabular-nums">
            Showing {filteredNotices.length} of {combinedNotices.length} active notices
          </p>
        </div>

        {filteredNotices.length === 0 ? (
          <div className="bg-white border border-[#CBD5E1] rounded-xl p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#0B1F3A]">
              No notices currently listed under &ldquo;{selectedCategory}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className="px-4 py-2 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer"
            >
              Show All Notices
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredNotices.map((notice) => (
              <article
                key={notice.id}
                className="bg-white border border-[#CBD5E1] border-t-2 border-t-[#174A85] rounded-xl p-6 flex flex-col justify-between space-y-4 shadow-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#EA580C]">{notice.category}</span>
                    <span className="font-mono text-[#64748B] tabular-nums">{notice.date}</span>
                  </div>
                  <h2 className="text-base font-bold text-[#0B1F3A] leading-snug">{notice.title}</h2>
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                    {notice.summary}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-[#64748B]">{notice.publishedBy}</span>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        notice.ctaRoute === '/books'
                          ? '/our-books'
                          : (notice.ctaRoute ?? '/courses')
                      )
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#174A85] hover:text-[#EA580C] cursor-pointer whitespace-nowrap"
                  >
                    {notice.ctaLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Institutional FAQs with Search */}
        <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
            <h2 className="text-xl font-bold text-[#0B1F3A] flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#174A85] shrink-0" />
              <span>Frequently Asked Institutional Questions</span>
            </h2>
            <input
              type="search"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Filter questions (e.g. fees, exams, certificate)..."
              aria-label="Filter institutional FAQs"
              className="w-full sm:w-72 px-3.5 py-2 text-xs text-[#0B1F3A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#174A85]"
            />
          </div>
          {filteredFaqs.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              No matching questions found. Reach out directly via our{' '}
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="font-semibold text-[#174A85] hover:underline cursor-pointer"
              >
                Contact Campus Desk
              </button>
              .
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredFaqs.map((faq) => (
                <div key={faq.question} className="py-4 first:pt-1 last:pb-0 space-y-1.5">
                  <h3 className="text-sm font-bold text-[#0B1F3A]">{faq.question}</h3>
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">{faq.answer}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Direct WhatsApp Batch Alerts CTA */}
        <div
          data-surface="dark"
          className="rounded-2xl bg-gradient-to-r from-[#0B1F3A] to-[#174A85] text-white p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white">
              Need Upcoming Batch Timings or Scholarship Dates on WhatsApp?
            </h2>
            <p className="text-xs sm:text-sm text-slate-200">
              Message our Varanasi academic desk for morning, afternoon, evening, or online batch schedules.
            </p>
          </div>
          <a
            href={getOfficialWhatsAppQuickConnectUrl(
              'Hello Empower Educare Academic Office, please share upcoming batch start dates and scholarship test timings.'
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-orange shrink-0 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Academic Desk
          </a>
        </div>
      </section>
    </div>
  );
}

// =============================================================================
// 7. UNIFIED DIGITAL ECOSYSTEM (/ecosystem)
// =============================================================================

export function EcosystemGatewaysPage({ navigate }: HubPageProps) {
  const portals = [
    {
      title: 'Public Career & Course Portal',
      pathLabel: 'empowereducare.com · /courses',
      desc: 'Explore all 20 official courses with transparent Online vs Optional Classroom fee separation, free practice tests, and direct online admissions.',
      cta: 'Browse Official Courses',
      onClick: () => navigate('/courses'),
    },
    {
      title: 'Student Learning Portal (LMS)',
      pathLabel: '/student-login · /student',
      desc: 'Read-only watermarked E-Books, PPT slides, recorded course videos, NotebookLM topic audios, module-locked exams, fee receipts, and certificates.',
      cta: 'Open Student Login',
      onClick: () => navigate('/student-login'),
    },
    {
      title: 'Authorized Franchisee Partner Portal',
      pathLabel: '/partner-login · /partners',
      desc: 'Dedicated role portal for authorized regional centers and institutional B2B partners accessing white-label study kits and center coordination.',
      cta: 'Open Partner Login',
      onClick: () => navigate('/partner-login'),
    },
    {
      title: 'Our e-Books & Publications Store',
      pathLabel: '/our-books',
      desc: 'Explore 16 practical accounting, TallyPrime, GST, Excel, CCC, Spoken English, and Career Yatra publications authored by Ashish Verma.',
      cta: 'Visit e-Books Store',
      onClick: () => navigate('/our-books'),
    },
    {
      title: 'Public Certificate Verification',
      pathLabel: '/verify',
      desc: 'Instant zero-PII verification of Empower Educare & Legacy IFAP Institute certificates (Since 2003) using Certificate Number or QR scan.',
      cta: 'Verify Certificate',
      onClick: () => navigate('/verify'),
    },
    {
      title: 'EMPOWER EDU-OS (Staff & Admin ERP)',
      pathLabel: '/admin-login · /admin',
      desc: 'Role-protected institutional ERP for CRM enquiries, 5-tab Student 360 admissions, immutable fee receipts, batches, exams, and audit logs.',
      cta: 'Open Admin Login',
      onClick: () => navigate('/admin-login'),
    },
  ];

  const governanceGuarantees = [
    {
      title: 'Unified Student ID Architecture',
      detail:
        'Learners enrolling in multiple courses retain one permanent Student ID across admissions, fee receipts, LMS lessons, and certificates.',
    },
    {
      title: 'Role-Isolated Login Gateways',
      detail:
        'Admin staff, enrolled students, and authorized franchisee partners authenticate through separate, permission-scoped login routes.',
    },
    {
      title: 'Zero-PII Public Verification',
      detail:
        'Public QR verification confirms authentic holder, course, grade, and status while keeping private phone, address, and payment balances hidden.',
    },
    {
      title: 'Legacy IFAP Continuity (Since 2003)',
      detail:
        'Institutional records spanning IFAP Institute and Empower Educare India Pvt. Ltd. (ISO 9001:2015, IAF, MCA, MSME) stay preserved long-term.',
    },
  ];

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <Layers className="w-4 h-4 shrink-0" />
            <span>One Brand · Connected Applications · Legacy Safe Since 2003</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            Empower Educare Unified Digital Ecosystem
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Access our live educational portals across web and Android—built around verified
            student records, separated role gateways, and transparent institutional governance.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {portals.map((portal) => (
            <div
              key={portal.title}
              className="bg-white border border-[#CBD5E1] border-t-2 border-t-[#174A85] rounded-xl p-6 flex flex-col justify-between space-y-4 shadow-xs"
            >
              <div className="space-y-2">
                <p className="font-mono text-xs font-bold text-[#EA580C]">{portal.pathLabel}</p>
                <h2 className="text-lg font-bold text-[#0B1F3A]">{portal.title}</h2>
                <p className="text-sm text-[#475569] leading-relaxed">{portal.desc}</p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={portal.onClick}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer whitespace-nowrap"
                >
                  {portal.cta}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Ecosystem Governance Guarantees */}
        <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div>
              <p className="text-xs font-semibold text-[#EA580C]">Security &amp; Data Contract</p>
              <h2 className="text-xl font-bold text-[#0B1F3A]">
                Ecosystem Architecture &amp; Governance Commitments
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/policies')}
              className="text-xs font-semibold text-[#174A85] hover:text-[#EA580C] hover:underline cursor-pointer whitespace-nowrap"
            >
              Review Legal &amp; Privacy Policies →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {governanceGuarantees.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5"
              >
                <h3 className="text-sm font-bold text-[#0B1F3A]">{item.title}</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#CBD5E1] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0B1F3A]">Official External Web &amp; App Links</h2>
            <p className="text-xs text-[#64748B]">
              Official Google Play Android App &amp; Brand Web Portals ({BRAND_METRICS.googleRatingDisplay})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {OFFICIAL_WEB_PORTALS.map((portal) => (
              <a
                key={portal.id}
                href={portal.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-[#174A85]" />
                {portal.displayUrl}
                <ExternalLink className="w-3 h-3 text-[#64748B]" />
              </a>
            ))}
            <a
              href={BRAND_LINKS.androidApp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold ee-btn-orange whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Google Play App
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

// =============================================================================
// 8. LEGAL & INSTITUTIONAL POLICIES (/policies)
// =============================================================================

const POLICY_SECTIONS = [
  {
    id: 'fee-separation',
    shortLabel: 'Fee Separation',
    icon: FileCheck2,
    title: '1. Online vs. Optional Classroom Fee Separation Policy',
    body: 'All published course fees on empowereducare.com represent the dedicated Online Course Fee unless Optional Classroom Lab Training at Nichibagh, Varanasi is explicitly selected by the learner. Optional classroom training fees are billed separately and clearly itemized on every EDU-OS fee receipt.',
    points: [
      'Classroom or computer lab charges are never bundled automatically into online enrollments.',
      'Course duration, digital access validity, and installment schedules are disclosed prior to enrollment.',
    ],
  },
  {
    id: 'refund',
    shortLabel: 'Refund Policy',
    icon: CreditCard,
    title: '2. Fee Payment Verification, Receipts & Refund Policy',
    body: 'All online UPI, bank transfer, Razorpay, and campus desk fee remittances are reconciled by the Empower Educare Accounts Desk against UTR/transaction references before official digital receipts are issued inside the Student Portal.',
    points: [
      'Every verified payment generates a numbered, immutable EDU-OS receipt with clear balance tracking.',
      'Refund, adjustment, or batch-transfer requests are reviewed strictly under the written enrollment terms issued at admission.',
    ],
  },
  {
    id: 'privacy',
    shortLabel: 'Privacy Policy',
    icon: ShieldCheck,
    title: '3. Student Privacy & Minimal Data Stewardship',
    body: 'Admission forms, enquiries, and student profiles collect strictly necessary academic, guardian, and contact details for course administration, billing, examination grading, and certificate verification. Sensitive government ID numbers (such as Aadhaar, PAN, Passport, or Voter ID) are neither solicited nor stored in public forms.',
    points: [
      'Uploaded student photos and academic qualification documents remain private to authorized academy staff.',
      'Public certificate verification displays only authentic holder name, course, issue date, grade, and VALID/REVOKED status—never private phone numbers or fee balances.',
    ],
  },
  {
    id: 'terms',
    shortLabel: 'Terms & Conditions',
    icon: Scale,
    title: '4. Website, Portal & Admissions Terms & Conditions',
    body: 'Use of the Empower Educare public website, Student Learning Portal, Partner Portal, and online admission forms is subject to truthful learner identity disclosure, respectful academic conduct, and compliance with portal role boundaries.',
    points: [
      'Online admission submissions create provisional applications pending fee verification and batch confirmation by the Admissions Office.',
      'Attempted unauthorized access, automated scraping, or credential sharing may lead to account suspension.',
    ],
  },
  {
    id: 'ip-license',
    shortLabel: 'Digital Content & IP',
    icon: Lock,
    title: '5. Digital Learning Content, E-Books & Intellectual Property License',
    body: 'Course syllabi, video playlists, read-only E-Books, PPT slide decks, NotebookLM topic audios, and authored publications provided inside the Student Learning Portal, Our e-Books store, and Android App are strictly for personal educational study during valid entitlement.',
    points: [
      'Unauthorized redistribution, public re-uploading, or commercial resale of Empower Educare materials is strictly prohibited.',
      'White-label study material templates (.docx / branded editions) are restricted exclusively to authorized partners under written commercial licensing.',
    ],
  },
  {
    id: 'assessment-legacy',
    shortLabel: 'Exams & Legacy Records',
    icon: GraduationCap,
    title: '6. Assessment Standard, Placement Honesty & Legacy IFAP Preservation',
    body: 'Formal course certificates require sequential completion of module assignments/assessments, minimum 33% marks in each mandatory assessment stage, >=33% overall aggregate, and fee clearance. Legacy records and certificate IDs issued since 2003 under IFAP Institute and Empower Educare remain permanently preserved for online verification.',
    points: [
      'Empower Educare provides honest career guidance, ATS resume workshops, and regional employer referrals—never misleading 100% job guarantees.',
      'Accreditation and quality registrations are maintained under ISO 9001:2015, IAF, MCA, and MSME institutional standards.',
    ],
  },
] as const;

export function PoliciesLegalPage({ navigate }: HubPageProps) {
  const scrollToPolicy = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section data-surface="dark" className="bg-[#0B1F3A] text-white border-b border-[#174A85]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Empower Educare India Pvt. Ltd. · Institutional Governance Since 2003</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            Legal, Privacy, Terms &amp; Fee Transparency Policies
          </h1>
          <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
            Clear student-first commitments governing fee transparency, digital study material
            licensing, privacy safeguards, and legacy certificate preservation since 2003.
          </p>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-6">
        {/* Quick Policy Section Jump Bar */}
        <nav
          aria-label="Policy Sections"
          className="bg-white border border-[#CBD5E1] rounded-xl p-3 flex flex-wrap items-center gap-1.5 shadow-xs"
        >
          {POLICY_SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToPolicy(item.id)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg text-[#174A85] hover:bg-[#F0F7FF] hover:text-[#0B1F3A] transition-colors cursor-pointer whitespace-nowrap"
            >
              {item.shortLabel}
            </button>
          ))}
        </nav>

        {POLICY_SECTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.id}
              id={item.id}
              className="scroll-mt-24 bg-white border border-[#CBD5E1] rounded-xl p-6 sm:p-7 space-y-3 shadow-xs"
            >
              <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
                <Icon className="w-5 h-5 text-[#174A85] shrink-0" />
                <span>{item.title}</span>
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">{item.body}</p>
              <ul className="space-y-1.5 pt-1 text-xs sm:text-sm text-[#0B1F3A]">
                {item.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                    <span className="leading-relaxed text-[#475569]">{pt}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}

        {/* Institutional Governance & Grievance Support Card */}
        <div className="bg-white border border-[#CBD5E1] border-t-2 border-t-[#174A85] rounded-xl p-6 space-y-4 shadow-xs">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#EA580C]">Administration &amp; Grievance Desk</p>
            <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A]">
              {BRAND_CONTACT.instituteLegalName}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              Main Campus: {BRAND_CONTACT.campusArea} · Primary Helpline:{' '}
              <span className="font-mono font-semibold text-[#0B1F3A]">
                {BRAND_CONTACT.primaryWhatsApp.display}
              </span>{' '}
              · Secondary Support:{' '}
              <span className="font-mono font-semibold text-[#0B1F3A]">
                {BRAND_CONTACT.secondaryWhatsApp.display}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigate('/verify')}
              className="px-4 py-2.5 text-xs font-bold rounded-lg ee-btn-blue cursor-pointer whitespace-nowrap"
            >
              Verify a Certificate
            </button>
            <button
              type="button"
              onClick={() => navigate('/pay-now')}
              className="px-4 py-2.5 text-xs font-semibold rounded-lg ee-btn-outline cursor-pointer whitespace-nowrap"
            >
              Fee Desk &amp; Receipts
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="px-4 py-2.5 text-xs font-semibold rounded-lg ee-btn-outline cursor-pointer whitespace-nowrap"
            >
              Contact Administration
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

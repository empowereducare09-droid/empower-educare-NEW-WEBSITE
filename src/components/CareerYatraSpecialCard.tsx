import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FileText,
  Languages,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';

interface CareerYatraSpecialCardProps {
  navigate: (path: string) => void;
  variant?: 'home' | 'courses';
}

const CAREER_YATRA_MODULES = [
  {
    num: '01',
    title: 'Government & Private Sector Careers: Scope, Skills & Selection',
  },
  {
    num: '02',
    title: 'Career Options After Class 10+2, Graduation & P.G.',
  },
  {
    num: '03',
    title: 'Beyond Jobs: Education, Entrepreneurship & Financial Support',
  },
  {
    num: '04',
    title: 'Future Career Trends in the AI Era: Jobs, Skills & Selection',
  },
  {
    num: '05',
    title:
      'How to Build Your Career Plan: From Confusion to Clarity (10-Step Framework + 5 Projects)',
  },
] as const;

const EXCLUSIVE_BONUS_GUIDES = [
  'Grooming & Hygiene',
  'Etiquettes & Manners',
  'Communication Skills',
  'Interview Skills',
  'The Black Box Resume/ATS Guide',
  'Freshman Interview Kit',
  'Procrastination Killer Guide',
  'Motivational Mindset Prompts',
  'The Pro Planner System',
] as const;

export function CareerYatraSpecialCard({
  navigate,
  variant = 'home',
}: CareerYatraSpecialCardProps) {
  return (
    <article
      aria-label="Special Category Program: Career Yatra — From Confusion to Clarity"
      className="relative rounded-2xl border-2 border-[#F97316]/65 bg-white shadow-lg overflow-hidden"
    >
      {/* Top Institutional Accent Bar */}
      <div
        data-surface="dark"
        className="bg-gradient-to-r from-[#0B1F3A] via-[#102A43] to-[#174A85] text-white px-6 py-5 sm:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#F97316]/40"
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#F97316] text-white px-2.5 py-1 text-xs font-bold tracking-wide uppercase">
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Special Category • Self-Guidance Program
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#F6A45B]/45 bg-white/10 px-2.5 py-1 text-xs font-semibold text-[#F6A45B]">
              Verified Details
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-medium text-slate-200">
              <Languages className="w-3.5 h-3.5 text-[#F6A45B]" aria-hidden="true" />
              Dual-Language (Hindi + English)
            </span>
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Career Yatra: From Confusion to Clarity
            </h2>
            <p className="text-sm sm:text-base font-semibold text-[#F6A45B]">
              Explore. Plan. Prepare. Achieve.
            </p>
          </div>

          <p className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-200">
            <UserCheck className="w-4 h-4 text-[#F97316] shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-white">Author / Mentor:</strong> Mr. Ashish Verma — Founder
              &amp; Director, Empower Educare (Career Visioning Expertise Since 2003)
            </span>
          </p>
        </div>

        {/* Pricing Block */}
        <div className="shrink-0 rounded-xl bg-white/10 border border-white/20 px-5 py-4 min-w-[235px] space-y-1.5">
          <p className="text-xs font-semibold text-[#F6A45B] uppercase tracking-wide">
            Special Category One-Time Fee
          </p>
          <div className="flex items-baseline gap-2.5">
            <span className="text-3xl font-bold font-mono tabular-nums text-white">
              ₹499/-
            </span>
            <span className="text-sm font-mono tabular-nums text-slate-300 line-through">
              ₹2,999/- MRP
            </span>
          </div>
          <p className="text-xs text-slate-200 font-medium">
            Classroom Training: <strong className="text-white">Not Required</strong>
          </p>
          <p className="text-[11px] text-slate-300 leading-snug">
            Recorded Videos: Not Included
          </p>
        </div>
      </div>

      {/* Main Content Body */}
      <div className="p-6 sm:p-8 space-y-6">
        {/* Format & Access Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[#F0F7FF] border border-[#174A85]/20 p-4 space-y-1">
            <p className="text-xs font-bold text-[#174A85] uppercase tracking-wide">
              Digital Access &amp; Format
            </p>
            <p className="text-xs sm:text-sm text-[#0B1F3A] font-medium leading-relaxed">
              Self-Paced Online Learning (12-Month Suggested Academic Roadmap; 12 Months Official
              Online Access; Lifetime Promotional Access Variant Noted in Brochure)
            </p>
          </div>

          <div className="rounded-xl bg-[#FFF7ED] border border-[#F97316]/30 p-4 space-y-1">
            <p className="text-xs font-bold text-[#EA580C] uppercase tracking-wide flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Core Learning Materials
            </p>
            <p className="text-xs sm:text-sm text-[#0B1F3A] font-medium leading-relaxed">
              5 Structured Career Guidance E-Books, PPTs &amp; Visual Guides · 5 Projects
              (10-Step Framework + 5 Projects) · Dual-Language (Hindi + English)
            </p>
          </div>

          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-1">
            <p className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wide">
              Delivery &amp; Classroom Policy
            </p>
            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              <strong className="text-[#0B1F3A]">Classroom Training:</strong> Not Required
              <br />
              <strong className="text-[#0B1F3A]">Recorded Videos:</strong> Not Included
            </p>
          </div>
        </div>

        {/* 5 Modules & 9 Exclusive Career Growth Bonus Guides */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 5 Modules */}
          <div className="lg:col-span-6 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#174A85] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#F97316] shrink-0" aria-hidden="true" />
                <span>5 Structured Self-Guidance Modules</span>
              </h3>
              <span className="font-mono text-xs font-semibold text-[#64748B]">
                10-Step Framework + 5 Projects
              </span>
            </div>
            <ol className="space-y-2 text-xs sm:text-sm">
              {CAREER_YATRA_MODULES.map((mod) => (
                <li
                  key={mod.num}
                  className="flex items-start gap-2.5 bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0B1F3A]"
                >
                  <span className="font-mono text-xs font-bold text-[#EA580C] shrink-0 mt-0.5">
                    M{mod.num}
                  </span>
                  <span className="leading-snug font-medium">{mod.title}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* 9 Exclusive Bonus Guides */}
          <div className="lg:col-span-6 rounded-xl border border-[#F97316]/35 bg-[#FFF7ED]/70 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0B1F3A] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#F97316] shrink-0" aria-hidden="true" />
                <span>9 Exclusive Career Growth Bonus Guides</span>
              </h3>
              <span className="text-xs font-semibold text-[#EA580C]">Included</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {EXCLUSIVE_BONUS_GUIDES.map((guide, index) => (
                <div
                  key={guide}
                  className="flex items-start gap-2 bg-white border border-[#F97316]/25 rounded-lg px-3 py-2 text-xs text-[#0B1F3A]"
                >
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-[#174A85] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="font-medium leading-snug">
                    {index + 1}. {guide}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Explicit Disclaimers + Action Buttons */}
        <div className="pt-4 border-t border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] px-4 py-3 text-xs text-[#475569] max-w-2xl">
            <ShieldAlert className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              <strong className="text-[#0B1F3A]">Important Disclosure:</strong> No formal
              examination or certification; no guaranteed job placement or 1-on-1 counselling.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/courses/career-yatra')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-blue"
            >
              View Full Program Details
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                navigate(
                  `/admissions?course=career-yatra&source=${variant}-special-category-card`
                )
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange"
            >
              Enquire for Career Yatra (₹499/-)
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

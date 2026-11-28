import {
  Bell,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  GraduationCap,
  MessageSquare,
  Smartphone,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { BRAND_LINKS } from '../data/brandConfig';

const PLAY_STORE_URL = BRAND_LINKS.androidApp;

const STUDENT_PARENT_FEATURES = [
  'Access Course Content',
  'Attendance Tracking',
  'Batch Management',
  'Exam Management',
  'Submit Assignments',
  'Track Your Progress',
  'Instant Notifications',
] as const;

const PARTNER_FEATURES = [
  'Student Enquiry Management',
  'Admission Management',
  'Batch Management',
  'Fee Management',
  'Course Management',
  'Test Management',
  'Individual & Group Chat',
  'Online/Offline Classes',
  'Study Material Distribution',
  'Marketing Campaign Tools',
] as const;

type AudienceView = 'all' | 'students-parents' | 'partners';

export function AndroidAppShowcase() {
  const [audienceView, setAudienceView] = useState<AudienceView>('all');

  const showStudentsParents =
    audienceView === 'all' || audienceView === 'students-parents';
  const showPartners = audienceView === 'all' || audienceView === 'partners';

  return (
    <section
      id="android-app"
      className="scroll-mt-20 bg-gradient-to-b from-[#F8FAFC] via-white to-[#F0F7FF] border-y border-[#E2E8F0] py-16 sm:py-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* LEFT COLUMN: Realistic Smartphone UI Preview */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-[320px]">
              {/* Subtle ambient framing behind phone */}
              <div
                className="pointer-events-none absolute -inset-4 rounded-[2.5rem] bg-gradient-to-tr from-[#174A85]/12 via-[#F97316]/8 to-transparent blur-xl"
                aria-hidden="true"
              />

              {/* Android Phone Chassis */}
              <div className="relative rounded-[2.4rem] bg-[#0B1F3A] p-3 shadow-2xl border border-[#1E3A5F]">
                {/* Top Speaker & Front Camera Notch */}
                <div className="flex items-center justify-center gap-2 pb-2.5 pt-0.5">
                  <span
                    className="w-12 h-1.5 rounded-full bg-slate-700"
                    aria-hidden="true"
                  />
                  <span
                    className="w-2 h-2 rounded-full bg-slate-600"
                    aria-hidden="true"
                  />
                </div>

                {/* Inner Screen */}
                <div className="rounded-[1.85rem] bg-white overflow-hidden border border-slate-200/80 shadow-inner">
                  {/* Android Status Bar */}
                  <div className="flex items-center justify-between px-4 py-2 bg-[#0B1F3A] text-white text-[10px] font-mono">
                    <span>9:41</span>
                    <span className="font-sans text-[10px] text-slate-200">
                      Empower Educare
                    </span>
                    <span>4G · 100%</span>
                  </div>

                  {/* Brand Welcome Header */}
                  <div className="bg-gradient-to-b from-[#F0F7FF] to-white px-5 pt-6 pb-5 text-center space-y-2.5 border-b border-[#E2E8F0]">
                    <div className="mx-auto w-16 h-16 rounded-2xl bg-white border border-[#E2E8F0] shadow-sm flex items-center justify-center p-2">
                      <img
                        src="/images/empower-educare-logo.png"
                        alt="Empower Educare Android App logo"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#174A85]">
                        Welcome To
                      </p>
                      <p
                        className="text-base font-extrabold tracking-tight text-[#0B1F3A]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        EMPOWER EDUCARE
                      </p>
                      <p className="text-[11px] text-[#475569] leading-snug">
                        Your go-to app for all your learning needs
                      </p>
                    </div>
                  </div>

                  {/* Login or Signup Preview Card */}
                  <div className="p-5 space-y-3.5 bg-white">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-[#0B1F3A]">
                        Login or Signup
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        Verify mobile number to access batches &amp; study materials
                      </p>
                    </div>

                    {/* Simulated Mobile Number Input */}
                    <div className="flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                      <span className="font-mono font-semibold text-[#0B1F3A] pr-2 border-r border-[#CBD5E1]">
                        +91
                      </span>
                      <span className="text-[#64748B]">Enter mobile number</span>
                    </div>

                    {/* Primary App Action */}
                    <div className="w-full py-2.5 px-3 rounded-lg bg-[#174A85] text-white text-center text-xs font-bold shadow-xs">
                      Verify mobile number
                    </div>

                    {/* Divider */}
                    <div className="flex items-center gap-2 text-[10px] text-[#94A3B8]">
                      <span className="h-px flex-1 bg-[#E2E8F0]" />
                      <span>OR</span>
                      <span className="h-px flex-1 bg-[#E2E8F0]" />
                    </div>

                    {/* WhatsApp Login Preview */}
                    <div className="w-full py-2 px-3 rounded-lg border border-[#16A34A]/40 bg-[#F0FDF4] text-[#15803D] text-center text-xs font-semibold flex items-center justify-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Login with WhatsApp</span>
                    </div>

                    {/* Compact Bottom Quick Feature Strip */}
                    <div className="pt-2 border-t border-[#E2E8F0] grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-[#F8FAFC] py-1.5 px-1">
                        <BookOpen className="w-3.5 h-3.5 text-[#174A85] mx-auto" />
                        <p className="text-[10px] font-medium text-[#0B1F3A] mt-0.5">
                          Content
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#F8FAFC] py-1.5 px-1">
                        <ClipboardCheck className="w-3.5 h-3.5 text-[#F97316] mx-auto" />
                        <p className="text-[10px] font-medium text-[#0B1F3A] mt-0.5">
                          Exams
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#F8FAFC] py-1.5 px-1">
                        <Bell className="w-3.5 h-3.5 text-[#174A85] mx-auto" />
                        <p className="text-[10px] font-medium text-[#0B1F3A] mt-0.5">
                          Alerts
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Android Navigation Gesture Bar */}
                  <div className="py-2 bg-white flex justify-center">
                    <span
                      className="w-20 h-1 rounded-full bg-slate-300"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Headline, Audience Capabilities & Google Play CTA */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-[#174A85]">
                <Smartphone className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>Official Empower Educare Mobile Platform · Android</span>
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0B1F3A] leading-tight">
                Learn Anytime, Anywhere with our Android App
              </h2>
              <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-2xl">
                Built for <strong>Students</strong>, <strong>Parents</strong>, and{' '}
                <strong>Partners</strong> — access structured digital courses, track attendance and
                progress, submit assignments, and manage institute operations seamlessly from one
                official Android application.
              </p>
            </div>

            {/* Clean Audience Filter Tabs */}
            <div
              role="tablist"
              aria-label="Android App audience capabilities"
              className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#E2E8F0]/70 border border-[#CBD5E1]/70"
            >
              {(
                [
                  { id: 'all', label: 'All Capabilities' },
                  { id: 'students-parents', label: 'For Students & Parents' },
                  { id: 'partners', label: 'For Partners' },
                ] as const
              ).map((tab) => {
                const active = audienceView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setAudienceView(tab.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0B1F3A] text-white shadow-xs'
                        : 'text-[#0B1F3A] hover:bg-white/80'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Feature Panels */}
            <div
              className={`grid grid-cols-1 ${
                audienceView === 'all' ? 'md:grid-cols-2' : ''
              } gap-5`}
            >
              {showStudentsParents && (
                <div className="bg-white border border-[#E2E8F0] border-t-2 border-t-[#174A85] rounded-xl p-5 sm:p-6 shadow-sm space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#174A85]">
                        For Students &amp; Parents
                      </p>
                      <h3 className="text-base font-bold text-[#0B1F3A] mt-0.5">
                        Learning, Exams &amp; Progress Tracking
                      </h3>
                    </div>
                    <div className="w-9 h-9 rounded-lg bg-[#F0F7FF] text-[#174A85] flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                  </div>

                  <ul className="space-y-2">
                    {STUDENT_PARENT_FEATURES.map((feature) => (
                      <li
                        key={feature}
                        className="flex items-start gap-2.5 text-sm text-[#334155]"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {showPartners && (
                <div className="bg-white border border-[#E2E8F0] border-t-2 border-t-[#F97316] rounded-xl p-5 sm:p-6 shadow-sm space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#EA580C]">
                        For Partners
                      </p>
                      <h3 className="text-base font-bold text-[#0B1F3A] mt-0.5">
                        Center Operations &amp; Growth Suite
                      </h3>
                    </div>
                    <div className="w-9 h-9 rounded-lg bg-[#FFF7ED] text-[#EA580C] flex items-center justify-center shrink-0">
                      <Briefcase className="w-5 h-5" />
                    </div>
                  </div>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2">
                    {PARTNER_FEATURES.map((feature) => (
                      <li
                        key={feature}
                        className="flex items-start gap-2.5 text-sm text-[#334155]"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Official Google Play Store CTA */}
            <div className="pt-2 flex flex-wrap items-center gap-4">
              <a
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3.5 px-5 py-3 rounded-xl bg-[#0B1F3A] hover:bg-[#174A85] text-white border border-[#0B1F3A] shadow-md transition-colors"
              >
                {/* Google Play Vector Glyph */}
                <svg
                  viewBox="0 0 24 24"
                  className="w-7 h-7 shrink-0"
                  aria-hidden="true"
                >
                  <path
                    fill="#34A853"
                    d="M3.6 2.3c-.3.3-.5.8-.5 1.4v16.6c0 .6.2 1.1.5 1.4l.1.1 9.3-9.3v-.2L3.7 2.2l-.1.1z"
                  />
                  <path
                    fill="#FBBC04"
                    d="M16.1 15.6l-3.1-3.1v-.2l3.1-3.1.1.1 3.7 2.1c1.1.6 1.1 1.6 0 2.2l-3.7 2.1-.1-.1z"
                  />
                  <path
                    fill="#EA4335"
                    d="M16.2 15.5L13 12.3 3.6 21.7c.4.4 1 .4 1.7 0l10.9-6.2z"
                  />
                  <path
                    fill="#4285F4"
                    d="M16.2 9.1L5.3 2.9c-.7-.4-1.3-.3-1.7 0L13 12.3l3.2-3.2z"
                  />
                </svg>
                <span className="text-left leading-tight">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-300 font-medium">
                    Get It On
                  </span>
                  <span className="block text-base font-bold text-white">
                    Google Play
                  </span>
                </span>
                <ExternalLink className="w-4 h-4 text-[#F6A45B] ml-1 shrink-0" />
              </a>

              <div className="text-xs text-[#475569] space-y-0.5">
                <p className="font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#174A85]" />
                  <span>Students · Parents · Partners</span>
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Available on Google Play Store
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

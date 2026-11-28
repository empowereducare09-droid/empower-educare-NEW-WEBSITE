import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Layers,
  MessageCircle,
  Quote,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AndroidAppShowcase } from '../components/AndroidAppShowcase';
import { GoogleReviewsBanner } from '../components/GoogleReviewsBanner';
import { AnimatedCounter, RevealSection } from '../components/MotionPrimitives';
import { ResilientImage } from '../components/ResilientImage';
import { getOfficialWhatsAppQuickConnectUrl } from '../config/campusContact';
import { INITIAL_NOTICES, PLACEMENT_STORIES } from '../data/records';
import {
  fetchPublishedCmsPage,
  type PublicCmsPageDto,
} from '../services/cmsService';
import {
  fetchPublishedPublicCourses,
  formatDuration,
  formatInr,
  listFeaturedPublicCourses,
  listPublicCourses,
} from '../services/courseService';
import { splitCourseDisplayTitle } from '../utils/courseMedia';
import type { CourseMasterRecord } from '../types/courseMaster';

interface HomePageProps {
  navigate: (path: string) => void;
  onOpenCareerQuiz: () => void;
}

export function HomePage({ navigate, onOpenCareerQuiz }: HomePageProps) {
  const [liveCourses, setLiveCourses] = useState<
    readonly CourseMasterRecord[] | null
  >(null);
  const [cmsPage, setCmsPage] = useState<PublicCmsPageDto | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchPublishedPublicCourses({ signal: controller.signal }).then(
      (courses) => {
        if (courses && courses.length > 0) setLiveCourses(courses);
      }
    );
    void fetchPublishedCmsPage('homepage', { signal: controller.signal }).then(
      (page) => {
        if (page) setCmsPage(page);
      }
    );
    return () => controller.abort();
  }, []);

  const publicCourses = liveCourses ?? listPublicCourses();
  const featuredCourses = (
    liveCourses
      ? liveCourses.filter((c) => c.featured === true)
      : listFeaturedPublicCourses()
  ).filter((c) => c.slug !== 'career-yatra');

  const cms = cmsPage?.content;

  return (
    <div className="bg-[#F1F5F9]">
      {cms?.bannerNotice && (
        <div
          data-surface="dark"
          className="bg-[#0B1F3A] border-b border-white/10 text-white text-xs py-2.5 px-4 text-center"
        >
          <div className="max-w-7xl mx-auto font-medium">{cms.bannerNotice}</div>
        </div>
      )}

      {/* 1. ARCHITECTURAL DEEP NAVY & ROYAL BLUE HERO BANNER */}
      <section
        data-surface="dark"
        className="ee-hero-architectural text-white border-b border-[#174A85]/40"
      >
        {/* Subtle animated radial ambient mesh glow */}
        <div
          className="pointer-events-none absolute -top-24 right-[8%] w-[460px] h-[460px] rounded-full bg-[#1E5BB0]/30 blur-3xl ee-hero-glow"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 left-[4%] w-[380px] h-[380px] rounded-full bg-[#F97316]/15 blur-3xl ee-hero-glow"
          aria-hidden="true"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-14 lg:pt-16 lg:pb-18">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch ee-reveal">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="flex items-center gap-3 text-sm font-semibold text-[#F6A45B]">
                <span
                  className="w-9 h-1 bg-[#F97316] rounded-full shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {cms?.heroEyebrow ||
                    'Established 2003 in Varanasi · Education, Technology & Skill Development'}
                </span>
              </div>

              <h1
                className="font-bold tracking-tight text-white leading-[1.06]"
                style={{ fontSize: 'clamp(2.35rem, 4.1vw, 3.7rem)' }}
              >
                {cms?.heroTitle || 'Empowering Education. Building Careers.'}
              </h1>

              <p className="text-base sm:text-lg text-slate-200/95 leading-relaxed max-w-xl">
                {cms?.heroSubtitle ||
                  'Job-ready accounting, TallyPrime, Excel analytics, computer concepts, and AI-powered career training—built on practical classroom pedagogy in Varanasi since 2003 and delivered across India online.'}
              </p>

              {/* Strictly 3 Primary Blueprint Hero CTAs — Vibrant Saffron-Orange Primary CTA */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate(cms?.primaryCtaPath || '/courses')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ee-btn-orange"
                >
                  {cms?.primaryCtaLabel || 'Explore Courses'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenCareerQuiz}
                  className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ee-btn-hero-ghost"
                >
                  Free Career Assessment
                </button>
                <button
                  type="button"
                  onClick={() => navigate(cms?.secondaryCtaPath || '/admissions')}
                  className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-semibold text-[#F6A45B] hover:text-white underline decoration-[#F97316] decoration-2 underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {cms?.secondaryCtaLabel || 'Admission Enquiry →'}
                </button>
              </div>

              <div className="pt-2 text-xs text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>Online Fee &amp; Optional Classroom Fee Shown Separately</span>
                <span aria-hidden="true">·</span>
                <span>{publicCourses.length} Official Career &amp; Skill Programs</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => navigate('/about')}
                  className="text-[#F6A45B] font-semibold hover:text-white hover:underline cursor-pointer"
                >
                  Our Journey Since 2003
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#0B1F3A]/60 shadow-2xl aspect-16/10 lg:aspect-auto lg:h-full flex flex-col ring-1 ring-white/10">
                <ResilientImage
                  src="/src/assets/images/course_accounting_lab_1795445714651.jpg"
                  alt="Practical financial accounting dashboard and spreadsheet study workspace illustration"
                  className="w-full h-full object-cover flex-1"
                  fallbackTitle="Accounting & Computing Study Workspace"
                  loading="eager"
                  fetchPriority="high"
                  width={800}
                  height={500}
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-column Glassmorphic Institutional Proof Strip with Animated Stat Counters */}
          <div className="mt-12 rounded-2xl border border-white/15 bg-white/[0.06] backdrop-blur-md p-6 sm:p-7">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="space-y-1.5">
                <div
                  className="w-9 h-1 bg-[#F97316] rounded-full mb-3"
                  aria-hidden="true"
                />
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                  Since <AnimatedCounter target={2003} formatLocale={false} />
                </p>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Continuous teaching heritage from IFAP Institute to Empower Educare in Varanasi
                </p>
              </div>

              <div className="space-y-1.5">
                <div
                  className="w-9 h-1 bg-[#F6A45B] rounded-full mb-3"
                  aria-hidden="true"
                />
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                  <AnimatedCounter target={10000} suffix="+" />
                </p>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Students mentored across Varanasi classrooms &amp; online career programs since 2003
                </p>
              </div>

              <div className="space-y-1.5">
                <div
                  className="w-9 h-1 bg-[#FFC629] rounded-full mb-3"
                  aria-hidden="true"
                />
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                  <AnimatedCounter target={4.7} decimals={1} suffix=" / 5 ★" />
                </p>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Verified Google rating trusted by accounting &amp; computer learners across India
                </p>
              </div>

              <div className="space-y-1.5">
                <div
                  className="w-9 h-1 bg-[#F97316] rounded-full mb-3"
                  aria-hidden="true"
                />
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                  <AnimatedCounter target={17} suffix="+ Books" formatLocale={false} />
                </p>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Practical accounting, TallyPrime &amp; IT study manuals authored by Ashish Verma
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. OFFICIAL COURSE CATALOGUE / OWNER-APPROVED FEATURED PROGRAMS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {featuredCourses.length > 0 ? (
          <>
            <RevealSection>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#CBD5E1]/70">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                    <span
                      className="w-7 h-1 bg-[#F97316] rounded-full shrink-0"
                      aria-hidden="true"
                    />
                    <span>Owner-Approved Featured Programs</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
                    Featured Career &amp; Skill Programs
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/courses')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174A85] hover:text-[#0B1F3A] hover:underline whitespace-nowrap cursor-pointer transition-colors"
                >
                  View all {publicCourses.length} courses &amp; compare
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </RevealSection>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {featuredCourses.map((course, idx) => {
                const onlineFee = formatInr(course.commercial.onlineCourseFeeInr);
                const duration = formatDuration(course.academic.durationMonths);
                const classroom = course.commercial.optionalClassroom;
                const classroomTotal =
                  classroom?.available === true
                    ? formatInr(classroom.totalClassroomFeeInr)
                    : null;
                const { shortTitle, parentheticalSubtitle } = splitCourseDisplayTitle(
                  course.name,
                  course.fullForm
                );

                return (
                  <RevealSection key={course.id} delayMs={Math.min(idx * 55, 220)}>
                    <article className="h-full bg-white border border-[#E2E8F0] border-t-2 border-t-[#174A85] hover:border-t-[#F97316] rounded-xl p-6 flex flex-col justify-between ee-card-interactive">
                      <div className="space-y-3">
                        <p className="text-xs font-medium text-[#64748B]">
                          {course.category && (
                            <>
                              <span className="text-[#174A85] font-semibold">
                                {course.category.label}
                              </span>{' '}
                              <span aria-hidden="true">·</span>{' '}
                            </>
                          )}
                          {duration ?? 'Duration not yet announced'}
                          {course.aiPowered === true && (
                            <>
                              {' '}
                              <span aria-hidden="true">·</span>{' '}
                              <span className="text-[#EA580C] font-semibold">AI-Powered</span>
                            </>
                          )}
                        </p>

                        <h3 className="text-lg font-bold text-[#0B1F3A] leading-snug">
                          <button
                            type="button"
                            onClick={() => navigate(`/courses/${course.slug}`)}
                            className="text-left hover:text-[#174A85] transition-colors cursor-pointer"
                          >
                            {shortTitle}
                          </button>
                        </h3>

                        {parentheticalSubtitle && (
                          <p className="text-sm text-[#64748B] leading-relaxed">
                            {parentheticalSubtitle}
                          </p>
                        )}
                      </div>

                      <div className="mt-6 pt-5 border-t border-[#E2E8F0] space-y-4">
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="rounded-lg bg-[#F0F7FF] p-2.5">
                            <span className="text-[#64748B] block">Online Course Fee</span>
                            <span className="text-base font-bold font-mono tabular-nums text-[#0B1F3A]">
                              {onlineFee ?? 'Not yet announced'}
                            </span>
                          </div>
                          <div className="rounded-lg bg-[#FFF7ED] p-2.5">
                            <span className="text-[#64748B] block">Optional Classroom</span>
                            <span className="text-sm font-semibold font-mono tabular-nums text-[#174A85]">
                              {classroom?.available === false
                                ? 'Not Required'
                                : classroomTotal ?? 'Not yet announced'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/courses/${course.slug}`)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#174A85] hover:text-[#EA580C] underline decoration-[#F97316] underline-offset-4 cursor-pointer whitespace-nowrap transition-colors"
                          >
                            Course Details →
                          </button>
                        </div>
                      </div>
                    </article>
                  </RevealSection>
                );
              })}
            </div>
          </>
        ) : (
          <RevealSection>
            <button
              type="button"
              onClick={() => navigate('/courses')}
              aria-label={`Open Official Empower Educare Course Catalogue — View all ${publicCourses.length} courses and compare`}
              className="group relative block w-full text-left rounded-2xl p-[1.5px] bg-gradient-to-r from-[#174A85]/45 via-[#F97316]/60 to-[#1E5BB0]/50 hover:from-[#174A85] hover:via-[#F97316] hover:to-[#1E5BB0] shadow-md hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F1F5F9] cursor-pointer"
            >
              <div
                data-surface="dark"
                className="relative overflow-hidden rounded-[15px] bg-gradient-to-br from-[#0B1F3A] via-[#102A43] to-[#174A85] text-white px-6 py-8 sm:px-10 sm:py-10"
              >
                {/* Subtle ambient glow accents that brighten gently on hover */}
                <div
                  className="pointer-events-none absolute -top-20 right-8 w-72 h-72 rounded-full bg-[#F97316]/15 blur-3xl opacity-70 group-hover:opacity-100 transition-opacity duration-500"
                  aria-hidden="true"
                />
                <div
                  className="pointer-events-none absolute -bottom-24 left-12 w-72 h-72 rounded-full bg-[#1E5BB0]/30 blur-3xl opacity-70 group-hover:opacity-100 transition-opacity duration-500"
                  aria-hidden="true"
                />

                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-7">
                  <div className="space-y-3.5 max-w-3xl">
                    <div className="inline-flex items-center gap-2.5 rounded-md border border-[#F6A45B]/35 bg-white/[0.07] px-3 py-1.5 text-xs font-semibold text-[#F6A45B]">
                      <BookOpen className="w-3.5 h-3.5 text-[#F97316] shrink-0" aria-hidden="true" />
                      <span>
                        Central Course Master · {publicCourses.length} Official Programs
                      </span>
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                      Official Empower Educare Course Catalogue
                    </h2>

                    <p className="text-sm sm:text-base text-slate-200/95 leading-relaxed">
                      Browse all {publicCourses.length} official programs registered in the Empower
                      Educare Central Course Master in official catalogue order. Verified courses
                      display complete modules, digital access terms, and separated fees.
                    </p>
                  </div>

                  <div className="shrink-0 flex flex-col items-start lg:items-end gap-2.5">
                    <span className="inline-flex items-center gap-2.5 rounded-lg px-6 py-3.5 text-sm font-bold whitespace-nowrap ee-btn-orange shadow-lg">
                      <span>View all {publicCourses.length} courses &amp; compare</span>
                      <ArrowRight
                        className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="text-xs text-slate-300/90">
                      Filter by category · Compare duration &amp; separated fees
                    </span>
                  </div>
                </div>

                <div className="relative mt-7 pt-5 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-200/90">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#F97316] shrink-0" aria-hidden="true" />
                    Official Catalogue Order (01–{String(publicCourses.length).padStart(2, '0')})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#F97316] shrink-0" aria-hidden="true" />
                    Online &amp; Optional Classroom Fees Displayed Separately
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#F97316] shrink-0" aria-hidden="true" />
                    Structured Syllabi &amp; AI-Powered Career Tracks
                  </span>
                </div>
              </div>
            </button>
          </RevealSection>
        )}

      </section>

      {/* 4. LEARNING MODES & FEE TRANSPARENCY — Soft Blue & Warm Saffron Contrast */}
      <section className="bg-white border-y border-[#E2E8F0] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                    <span
                      className="w-7 h-1 bg-[#F97316] rounded-full shrink-0"
                      aria-hidden="true"
                    />
                    <span>Flexible Learning Architecture</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
                    Online, Classroom &amp; Hybrid—With Transparent Fee Separation
                  </h2>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Online course pricing and optional Varanasi classroom/computer lab fees are
                    always displayed separately. Classroom fees are never added automatically to
                    online enrollment fees.
                  </p>
                </div>

                {/* Warm Saffron Tint Callout (#FFF7ED) */}
                <div className="rounded-xl border border-[#F97316]/35 bg-[#FFF7ED] p-6 space-y-3 shadow-sm">
                  <div
                    className="w-9 h-1 bg-[#F97316] rounded-full"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold text-[#EA580C]">Career Guidance Tool</p>
                  <h3 className="text-lg font-bold text-[#0B1F3A]">
                    Unsure Which Program Fits Your Background?
                  </h3>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Answer 4 quick questions about your education background, career goal, and
                    preferred mode to get an instant course suggestion—no registration required.
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={onOpenCareerQuiz}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange"
                    >
                      Start Free Career Assessment
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/career-counselor')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg border border-[#F97316]/40 bg-white text-[#0B1F3A] hover:bg-[#FFF7ED] cursor-pointer whitespace-nowrap transition-colors"
                    >
                      AI Career Counselor
                    </button>
                  </div>
                </div>

                {/* Direct WhatsApp Enquiry & CRM-Attributed Callback Strip */}
                <div
                  data-testid="home-whatsapp-enquiry-card"
                  className="rounded-xl border border-emerald-200 bg-[#F0FDF4] p-5 space-y-3"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Direct WhatsApp Admissions Desk · Varanasi &amp; Online</span>
                  </div>
                  <p className="text-xs text-[#334155] leading-relaxed">
                    Prefer WhatsApp for syllabus details, separated Online vs Classroom fee info, or batch timings? Chat directly or log a tracked WhatsApp callback enquiry.
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={getOfficialWhatsAppQuickConnectUrl()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#15803D] transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      WhatsApp Enquiry Now
                    </a>
                    <button
                      type="button"
                      onClick={() => navigate('/admissions?source=whatsapp')}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 cursor-pointer whitespace-nowrap transition-colors"
                    >
                      Log WhatsApp Callback Form →
                    </button>
                  </div>
                </div>
              </div>

              {/* Royal Blue Tint Container (#F0F7FF) */}
              <div className="lg:col-span-7 flex flex-col justify-between divide-y divide-[#174A85]/12 border border-[#174A85]/18 rounded-2xl bg-[#F0F7FF] shadow-sm">
                {[
                  {
                    index: '01.',
                    title: 'Online Self-Paced + Guided Learning',
                    detail:
                      'Structured video curriculum, practical exercises, AI workflow modules (Free till Consumed Daily Limits), and verifiable completion certificates accessible across India.',
                    meta: 'Dedicated Online Course Fee · Separate from campus lab charges',
                  },
                  {
                    index: '02.',
                    title: 'Varanasi Campus Classroom & Computer Lab (Optional)',
                    detail:
                      'Where optional classroom training is available, in-person lab supervision and faculty mentorship at our Varanasi campus are billed separately on a course-specific installment schedule.',
                    meta: 'Optional Classroom Fee · Never bundled automatically with online fees',
                  },
                  {
                    index: '03.',
                    title: 'Structured Course Overviews & Read-Only Student Materials',
                    detail:
                      'Verified courses present their official module structure and fee separation clearly. Eligible enrolled students access digital study materials in read-only mode through the separate authenticated student system within their access validity.',
                    meta: 'Inspect verified course details inside the official catalogue',
                  },
                ].map((row) => (
                  <div key={row.index} className="p-6 sm:p-7 space-y-2">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono text-sm font-bold text-[#EA580C]">
                        {row.index}
                      </span>
                      <h3 className="text-lg font-bold text-[#0B1F3A]">{row.title}</h3>
                    </div>
                    <p className="text-sm text-[#475569] leading-relaxed">{row.detail}</p>
                    <p className="text-xs font-semibold text-[#174A85] pt-1">{row.meta}</p>
                  </div>
                ))}
              </div>
            </div>
          </RevealSection>
        </div>
      </section>

      {/* 4B. OFFICIAL ANDROID APP SHOWCASE (Students, Parents & Partners) */}
      <AndroidAppShowcase />

      {/* 5. VERIFIED 4.7★ GOOGLE REVIEWS & STUDENT TRUST BANNER */}
      <RevealSection>
        <GoogleReviewsBanner variant="home" showSocialBar />
      </RevealSection>

      {/* 5B. STUDENT TESTIMONIALS & ALUMNI CAREER JOURNEYS */}
      <section
        data-testid="home-testimonials-section"
        className="bg-[#F8FAFC] border-t border-[#E2E8F0] py-14"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#CBD5E1]/70">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                  <span
                    className="w-7 h-1 bg-[#F97316] rounded-full shrink-0"
                    aria-hidden="true"
                  />
                  <span>Student Testimonials &amp; Success Stories</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
                  Verified Alumni Journeys From Varanasi &amp; Online Batches
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/jobs')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174A85] hover:text-[#0B1F3A] hover:underline whitespace-nowrap cursor-pointer transition-colors"
              >
                Explore Career Readiness &amp; Openings
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              {PLACEMENT_STORIES.map((story) => (
                <article
                  key={story.name}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between space-y-4 shadow-xs"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span className="font-semibold text-[#174A85]">{story.course}</span>
                      <Quote className="w-4 h-4 text-[#F97316] shrink-0" aria-hidden="true" />
                    </div>
                    <p className="text-sm text-[#334155] leading-relaxed">
                      &ldquo;{story.beforeAfter}&rdquo;
                    </p>
                  </div>
                  <div className="pt-4 border-t border-[#E2E8F0] space-y-1">
                    <p className="text-sm font-bold text-[#0B1F3A]">{story.name}</p>
                    <p className="text-xs text-[#475569]">{story.role}</p>
                    <p className="text-xs font-semibold text-emerald-700 pt-0.5">
                      {story.salaryOutcome}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            <p className="mt-5 text-xs text-[#64748B]">
              Note: Alumni journeys reflect individual student performance and practical skill readiness. Empower Educare provides structured training and placement guidance without making guaranteed job claims.
            </p>
          </RevealSection>
        </div>
      </section>

      {/* 5C. LATEST UPDATES, BATCH NOTICES & ANNOUNCEMENTS */}
      <section
        data-testid="home-latest-updates-section"
        className="bg-white border-t border-[#E2E8F0] py-14"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E2E8F0]">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                  <Bell className="w-3.5 h-3.5 text-[#F97316] shrink-0" aria-hidden="true" />
                  <span>Academic Office &amp; EDU-OS Bulletins</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
                  Latest Updates, New Batches &amp; Notices
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/updates')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174A85] hover:text-[#0B1F3A] hover:underline whitespace-nowrap cursor-pointer transition-colors"
              >
                View all official notices
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              {INITIAL_NOTICES.slice(0, 3).map((notice) => (
                <article
                  key={notice.id}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span className="font-semibold text-[#EA580C]">{notice.category}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
                        <Calendar className="w-3 h-3" aria-hidden="true" />
                        {notice.date}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#0B1F3A] leading-snug">
                      {notice.title}
                    </h3>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      {notice.summary}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#64748B] truncate">
                      {notice.publishedBy}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(notice.ctaRoute ?? '/updates')}
                      className="text-xs font-semibold text-[#174A85] hover:text-[#EA580C] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      {notice.ctaLabel ?? 'View Notice'} →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </RevealSection>
        </div>
      </section>

      {/* 6. PUBLICATIONS OVERVIEW & UNIFIED DIGITAL ECOSYSTEM */}
      <section className="bg-white border-t border-[#E2E8F0] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              {/* Books & Verified Records Note */}
              <div className="lg:col-span-6 p-7 sm:p-8 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl flex flex-col justify-between space-y-6 shadow-sm">
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-[#174A85]">
                    Empower Educare Publications &amp; Student Outcomes
                  </p>
                  <h2 className="text-2xl font-bold text-[#0B1F3A]">
                    Authored Study Books &amp; Verified Alumni Records
                  </h2>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Empower Educare’s courses are backed by 17+ structured books and e-books authored
                    by Ashish Verma covering Financial Accounting, TallyPrime, GST, Excel, Office
                    Productivity, Computer Concepts, and Career Readiness.
                  </p>
                  <ul className="space-y-2.5 text-sm text-[#0B1F3A] pt-2">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                      <span>
                        Read-only digital E-Books &amp; PPTs available inside the Student Portal &amp; Android App.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                      <span>
                        QR-verifiable certificates and authentic IFAP &amp; Empower Educare student records preserved online.
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/founder')}
                    className="px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-blue"
                  >
                    About Publications &amp; Author
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/courses')}
                    className="px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-outline"
                  >
                    Browse Courses
                  </button>
                </div>
              </div>

              {/* Unified Digital Ecosystem Architecture */}
              <div
                data-surface="dark"
                className="lg:col-span-6 bg-gradient-to-br from-[#0B1F3A] via-[#102A43] to-[#174A85] text-white rounded-2xl p-7 sm:p-8 flex flex-col justify-between space-y-6 border-t-2 border-[#F97316] shadow-lg"
              >
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
                    <Layers className="w-4 h-4 shrink-0" />
                    One Brand · One Connected Ecosystem · Separate Secure Applications
                  </div>
                  <h2 className="text-2xl font-bold text-white">
                    Empower Educare Unified Digital Architecture
                  </h2>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    Public website, internal EDU-OS ERP, Student LMS, and Partner Portal are
                    architected as separate secure interfaces sharing an approved, legacy-safe data
                    contract.
                  </p>
                </div>

                <div className="divide-y divide-white/15 border-y border-white/15 text-sm">
                  {[
                    {
                      domain: 'empowereducare.com',
                      role: 'Official Public Website · Courses, Free Tests, Admissions & Verification',
                    },
                    {
                      domain: 'empowereducare.com/admin',
                      role: 'EMPOWER EDU-OS · Director · Staff · CRM · Accounts ERP',
                    },
                    {
                      domain: 'empowereducare.com/student',
                      role: 'Student LMS · Courses · Videos · Assessments · Certificates',
                    },
                    {
                      domain: 'empowereducare.com/partners',
                      role: 'Authorized Partners · Center Network · White-Label Curriculum',
                    },
                  ].map((item) => (
                    <div
                      key={item.domain}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <span className="font-mono text-xs text-[#F6A45B]">{item.domain}</span>
                      <span className="text-xs text-slate-200">{item.role}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('/courses')}
                    className="px-4 py-2.5 text-sm font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange"
                  >
                    Explore Course Catalogue
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/about')}
                    className="px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-hero-ghost"
                  >
                    Read Institute Overview
                  </button>
                </div>
              </div>
            </div>
          </RevealSection>
        </div>
      </section>
    </div>
  );
}

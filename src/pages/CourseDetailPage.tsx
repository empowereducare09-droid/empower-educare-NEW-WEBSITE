import {
  ArrowLeft,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  FileText,
  GraduationCap,
  Headphones,
  HelpCircle,
  Layers,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { devPreviewStore } from '../admin/services/devPreviewData';
import { CourseMediaGallery } from '../components/courses/CourseMediaGallery';
import { CoursePosterBanner } from '../components/courses/CoursePosterBanner';
import {
  BRAND_CONTACT,
  BRAND_LINKS,
  BRAND_METRICS,
  buildPrimaryWhatsAppCourseUrl,
} from '../data/brandConfig';
import {
  formatDuration,
  formatInr,
  hasVerifiedCombinedFee,
  hasVerifiedCommercialInfo,
  hasVerifiedDuration,
  hasVerifiedModuleOutline,
} from '../services/courseService';
import type { CourseMasterRecord } from '../types/courseMaster';
import {
  getCourseContentBadges,
  hasCourseRecordedVideos,
  splitCourseDisplayTitle,
} from '../utils/courseMedia';

export interface CourseDetailPageProps {
  readonly course: CourseMasterRecord;
  readonly totalCourseCount: number;
  readonly navigate: (path: string) => void;
  readonly onOpenCareerQuiz: () => void;
}

type DetailTab = 'overview' | 'content';

const NOT_ANNOUNCED = 'To be updated / Confirmed at Admission Desk';

function formatDigitalAccessLine(course: CourseMasterRecord): string | null {
  if (
    course.academic.durationLabel === '45 Days' &&
    course.digitalAccess.totalAccessMonths === 3 &&
    course.digitalAccess.additionalAccessMonths === 1.5
  ) {
    return '90 Days total digital access (includes 45 additional days)';
  }
  const total = formatDuration(course.digitalAccess.totalAccessMonths);
  if (!total) return null;
  const additional = course.digitalAccess.additionalAccessMonths;
  if (typeof additional === 'number' && additional > 0) {
    if (additional === 1.5) {
      return `${total} total digital access (includes 45 additional days)`;
    }
    const unit = additional === 1 ? 'month' : 'months';
    return `${total} total digital access (includes ${additional} additional ${unit})`;
  }
  return `${total} total digital access`;
}

function renderMaterialStatusLabel(val: boolean | string | null): string {
  if (val === true) return 'Included (Enrolled Students)';
  if (val === false) return 'Not Included';
  if (typeof val === 'string' && val.trim().length > 0) return val;
  return 'Confirmed upon course update';
}

export function CourseDetailPage({
  course,
  totalCourseCount,
  navigate,
  onOpenCareerQuiz,
}: CourseDetailPageProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [expandedModules, setExpandedModules] = useState<Record<number, boolean>>({
    0: true,
  });
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [showFreePreviewModal, setShowFreePreviewModal] = useState(false);

  // Reset tab, modals & expanded modules cleanly when switching between courses
  useEffect(() => {
    setActiveTab('overview');
    setExpandedModules({ 0: true });
    setOpenFaqIdx(0);
    setShowFreePreviewModal(false);
  }, [course.slug]);

  useEffect(() => {
    if (!showFreePreviewModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowFreePreviewModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showFreePreviewModal]);

  const commercialVerified = hasVerifiedCommercialInfo(course);
  const durationVerified = hasVerifiedDuration(course);
  const modulesVerified = hasVerifiedModuleOutline(course);
  const combinedVerified = hasVerifiedCombinedFee(course);

  const onlineFeeLabel = formatInr(course.commercial.onlineCourseFeeInr);
  const academicDurationLabel =
    course.academic.durationLabel ?? formatDuration(course.academic.durationMonths);
  const totalAccessLabel =
    course.academic.durationLabel === '45 Days' &&
    course.digitalAccess.totalAccessMonths === 3 &&
    course.digitalAccess.additionalAccessMonths === 1.5
      ? '90 Days'
      : formatDuration(course.digitalAccess.totalAccessMonths);
  const digitalAccessLine = formatDigitalAccessLine(course);
  const classroom = course.commercial.optionalClassroom;
  const classroomDurationLabel = formatDuration(classroom?.durationMonths);
  const classroomInstAmt = formatInr(classroom?.installmentAmountInr);
  const classroomTotalLabel = formatInr(classroom?.totalClassroomFeeInr);
  const combinedTotalLabel = combinedVerified
    ? formatInr(classroom?.combinedTotalInr)
    : null;

  const contentBadges = getCourseContentBadges(course);
  const lp = course.learningPackage;
  const includesRecordedVideos =
    course.hasRecordedVideos !== undefined
      ? course.hasRecordedVideos
      : hasCourseRecordedVideos(lp.recordedVideos);
  const { shortTitle, parentheticalSubtitle } = splitCourseDisplayTitle(
    course.name,
    course.fullForm
  );
  const firstModule = course.academic.modules[0];
  const resolvedPreviewTitle =
    course.freePreviewTitle?.trim() ||
    (firstModule
      ? `Sample Chapter: Module ${firstModule.moduleNumber} — ${firstModule.title}`
      : `${shortTitle} — Free Course Preview`);
  const resolvedPreviewBody =
    course.freePreviewContent?.trim() ||
    [
      course.shortDescription || course.tagline || course.fullDescription,
      firstModule
        ? `Module ${firstModule.moduleNumber} Preview (${firstModule.title}): ${
            firstModule.topicGroups.length > 0
              ? firstModule.topicGroups.map((g) => g.topicTitle).join(', ')
              : firstModule.topics.join(', ') || 'Foundational practical concepts and guided workflows.'
          }`
        : null,
    ]
      .filter(Boolean)
      .join('\n\n') ||
    'Preview the structured learning roadmap, practical lab approach, and assessment standards before enrolling in the full program.';

  const rawPolicyEntries: ReadonlyArray<{ label: string; value: string | null }> = [
    { label: 'Digital Access Validity', value: course.policies.digitalAccessValidityPolicy },
    { label: 'Additional Access Period', value: course.policies.additionalAccessPolicy },
    {
      label: 'Classroom Training Conditions',
      value: course.policies.classroomTrainingConditions,
    },
    { label: 'Support & Doubt Clearing', value: course.policies.supportAndDoubtClearing },
    {
      label: 'Assessment & Certification Conditions',
      value: course.policies.assessmentAndCertificationConditions,
    },
    {
      label: 'Refund / Cancellation Policy',
      value: course.policies.refundOrCancellationPolicy,
    },
  ];

  const verifiedPolicyEntries = rawPolicyEntries.filter(
    (entry): entry is { label: string; value: string } => Boolean(entry.value)
  );

  const hasCareerSection =
    course.career.targetAudience.length > 0 ||
    Boolean(course.career.eligibility) ||
    course.career.potentialCareerRoles.length > 0 ||
    course.career.careerPreparation.length > 0 ||
    Boolean(course.career.placementDisclaimer);

  const allModulesExpanded =
    course.academic.modules.length > 0 &&
    course.academic.modules.every((_, idx) => Boolean(expandedModules[idx]));

  const toggleModule = (idx: number) => {
    setExpandedModules((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const toggleAllModules = () => {
    if (allModulesExpanded) {
      setExpandedModules({ 0: true });
    } else {
      const next: Record<number, boolean> = {};
      course.academic.modules.forEach((_, idx) => {
        next[idx] = true;
      });
      setExpandedModules(next);
    }
  };

  const whatsAppCourseUrl = buildPrimaryWhatsAppCourseUrl({
    courseName: course.name,
  });

  const moduleCount = course.academic.modules.length || course.academic.moduleCount || 0;

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      {/* Executive EdTech Course Hero Header */}
      <section
        data-surface="dark"
        className="bg-[#0B1F3A] text-white border-b-2 border-[#F6A45B]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-11">
          {/* Breadcrumb Trail */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <nav
              aria-label="Course breadcrumb"
              className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300"
            >
              <button
                type="button"
                onClick={() => navigate('/courses')}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-200 hover:text-[#F6A45B] cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                All {totalCourseCount} Courses
              </button>
              {course.category && (
                <>
                  <span aria-hidden="true" className="text-slate-500">
                    /
                  </span>
                  <span className="text-[#F6A45B] font-semibold">
                    {course.category.label}
                  </span>
                </>
              )}
              {course.level && (
                <>
                  <span aria-hidden="true" className="text-slate-500">
                    /
                  </span>
                  <span>{course.level}</span>
                </>
              )}
            </nav>

            {course.code && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-[11px] font-mono font-semibold text-slate-100">
                <ShieldCheck className="w-3.5 h-3.5 text-[#F6A45B]" />
                Code: {course.code}
              </span>
            )}
          </div>

          {/* Hero Title & Subtitle */}
          <div className="max-w-4xl space-y-3">
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
              {shortTitle}
            </h1>

            {parentheticalSubtitle && (
              <p className="text-sm sm:text-lg text-slate-200 leading-relaxed">
                {parentheticalSubtitle}
              </p>
            )}

            {course.tagline ? (
              <p className="text-sm sm:text-base text-[#F6A45B] font-medium leading-relaxed">
                {course.tagline}
              </p>
            ) : !parentheticalSubtitle && course.shortDescription ? (
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                {course.shortDescription}
              </p>
            ) : null}

            {/* Verified Content Type Indicators / Badges */}
            <div
              className="pt-2 flex flex-wrap items-center gap-2"
              aria-label="Course content indicators"
              data-testid="course-content-badges"
            >
              {contentBadges.map((badge) => {
                const toneClasses =
                  badge.tone === 'amber'
                    ? 'bg-[#F6A45B]/15 text-[#F6A45B] border-[#F6A45B]/45'
                    : badge.tone === 'emerald'
                      ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40'
                      : badge.tone === 'indigo'
                        ? 'bg-indigo-400/15 text-indigo-200 border-indigo-300/40'
                        : 'bg-sky-400/15 text-sky-200 border-sky-300/40';

                const Icon =
                  badge.id === 'recorded-videos'
                    ? Video
                    : badge.id === 'ai-powered'
                      ? Sparkles
                      : badge.id === 'free-preview'
                        ? ShieldCheck
                        : FileText;

                if (badge.id === 'free-preview') {
                  return (
                    <button
                      key={badge.id}
                      type="button"
                      onClick={() => setShowFreePreviewModal(true)}
                      data-testid="open-free-preview-button"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-bold tracking-wider uppercase cursor-pointer hover:bg-[#F6A45B]/25 transition-colors ${toneClasses}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      {badge.label}
                    </button>
                  );
                }

                return (
                  <span
                    key={badge.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-bold tracking-wider uppercase ${toneClasses}`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {badge.label}
                  </span>
                );
              })}

              {durationVerified && academicDurationLabel && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-white/20 bg-white/10 text-[11px] font-semibold text-slate-100">
                  <Clock className="w-3.5 h-3.5 text-[#F6A45B]" />
                  {academicDurationLabel}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column EdTech Body */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT MAIN COLUMN (8 cols) */}
          <div className="lg:col-span-8 space-y-6 min-w-0">
            {/* Horizontal 3-Card Media Preview Gallery */}
            <CourseMediaGallery course={course} navigate={navigate} />

            {/* Sticky Tab Bar: OVERVIEW | CONTENT */}
            <div className="sticky top-16 z-20 bg-[#F8FAFC]/95 backdrop-blur-xs pt-1 pb-2">
              <div
                role="tablist"
                aria-label="Course detail sections"
                className="flex items-center gap-2 bg-white border border-[#E2E8F0] rounded-xl p-1.5 shadow-xs"
              >
                <button
                  type="button"
                  role="tab"
                  id="tab-overview"
                  aria-selected={activeTab === 'overview'}
                  aria-controls="course-tab-overview"
                  onClick={() => setActiveTab('overview')}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'overview'
                      ? 'bg-[#0B1F3A] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#102A43] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <BookOpen
                    className={`w-4 h-4 ${
                      activeTab === 'overview' ? 'text-[#F6A45B]' : 'text-[#64748B]'
                    }`}
                  />
                  <span>OVERVIEW</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  id="tab-content"
                  aria-selected={activeTab === 'content'}
                  aria-controls="course-tab-content"
                  onClick={() => setActiveTab('content')}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'content'
                      ? 'bg-[#0B1F3A] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#102A43] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Layers
                    className={`w-4 h-4 ${
                      activeTab === 'content' ? 'text-[#F6A45B]' : 'text-[#64748B]'
                    }`}
                  />
                  <span>
                    CONTENT {moduleCount > 0 ? `(${moduleCount} Modules)` : '& SYLLABUS'}
                  </span>
                </button>
              </div>
            </div>

            {/* ================= OVERVIEW TAB PANEL ================= */}
            {activeTab === 'overview' && (
              <div
                id="course-tab-overview"
                role="tabpanel"
                aria-labelledby="tab-overview"
                className="space-y-6 ee-reveal"
              >
                {/* Institute Trust Bar */}
                <div className="rounded-xl bg-white border border-[#E2E8F0] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[#102A43]">
                      <span className="inline-flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-[#F97316]" />
                        Excellence Since 2003
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-[#174A85]" />
                        10,000+ Students Trained
                      </span>
                      <a
                        href={BRAND_LINKS.googleReviews}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[#174A85] hover:text-[#0B1F3A] hover:underline"
                      >
                        <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                        {BRAND_METRICS.googleRatingDisplay} Google Rated
                      </a>
                    </div>
                    <span className="text-[11px] font-medium text-[#64748B]">
                      Nichibagh, Varanasi · India
                    </span>
                  </div>
                </div>

                {/* Key Verified Academic & Access KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Academic Duration
                    </p>
                    <p className="mt-1 text-base font-extrabold text-[#102A43] tabular-nums">
                      {academicDurationLabel ?? 'TBA'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Digital Access
                    </p>
                    <p className="mt-1 text-base font-extrabold text-[#174A85] tabular-nums">
                      {totalAccessLabel ?? 'Included'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Curriculum Depth
                    </p>
                    <p className="mt-1 text-base font-extrabold text-[#102A43] tabular-nums">
                      {moduleCount > 0 ? `${moduleCount} Modules` : 'Structured'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Study Format
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-[#102A43]">
                      {includesRecordedVideos ? 'Videos + E-Books' : 'E-Books & PPTs'}
                    </p>
                  </div>
                </div>

                {/* About the Course */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-xl font-bold text-[#102A43]">
                      About This Course
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('content')}
                      className="text-xs font-bold text-[#174A85] hover:text-[#0B1F3A] hover:underline cursor-pointer"
                    >
                      View Full Syllabus ({moduleCount} Modules) →
                    </button>
                  </div>

                  {course.fullDescription ? (
                    <p className="text-sm sm:text-base text-[#334155] leading-relaxed whitespace-pre-line">
                      {course.fullDescription}
                    </p>
                  ) : course.shortDescription ? (
                    <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
                      {course.shortDescription}
                    </p>
                  ) : (
                    <p className="text-sm text-[#64748B] leading-relaxed">
                      Official Empower Educare training program. Contact our Admission Desk for
                      detailed academic counseling.
                    </p>
                  )}

                  {lp.learningMethodology.length > 0 && (
                    <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                        Verified Learning Methodology
                      </h3>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {lp.learningMethodology.map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2 text-xs sm:text-sm text-[#334155]"
                          >
                            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {lp.practicalLearningStructure && (
                    <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-xs sm:text-sm text-[#334155] leading-relaxed">
                      <span className="font-bold text-[#102A43]">
                        Practical Learning Structure:{' '}
                      </span>
                      {lp.practicalLearningStructure}
                    </div>
                  )}
                </div>

                {/* Course Objectives & Learning Outcomes */}
                {course.academic.learningOutcomes.length > 0 && (
                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-4">
                    <div className="flex items-center gap-2.5">
                      <Target className="w-5 h-5 text-[#F97316] shrink-0" />
                      <h2 className="text-xl font-bold text-[#102A43]">
                        Course Objectives &amp; Learning Outcomes
                      </h2>
                    </div>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {course.academic.learningOutcomes.map((outcome) => (
                        <li
                          key={outcome}
                          className="flex items-start gap-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs sm:text-sm text-[#334155]"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                          <span>{outcome}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Who Should Join & Career Opportunities */}
                {hasCareerSection && (
                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-6">
                    <div className="flex items-center gap-2.5">
                      <Briefcase className="w-5 h-5 text-[#174A85] shrink-0" />
                      <h2 className="text-xl font-bold text-[#102A43]">
                        Who Should Join &amp; Career Opportunities
                      </h2>
                    </div>

                    {course.career.eligibility && (
                      <div className="rounded-lg bg-[#F0F7FF] border border-[#BFDBFE] p-4">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                          Eligibility Criteria
                        </p>
                        <p className="mt-1 text-sm text-[#102A43] leading-relaxed">
                          {course.career.eligibility}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {course.career.targetAudience.length > 0 && (
                        <div className="space-y-2.5">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                            Ideal For / Who Should Join
                          </h3>
                          <ul className="space-y-2">
                            {course.career.targetAudience.map((aud) => (
                              <li
                                key={aud}
                                className="flex items-start gap-2 text-xs sm:text-sm text-[#334155]"
                              >
                                <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                                <span>{aud}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {course.career.potentialCareerRoles.length > 0 && (
                        <div className="space-y-2.5">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                            Potential Career Roles
                          </h3>
                          <div className="flex flex-wrap gap-2">
                            {course.career.potentialCareerRoles.map((role) => (
                              <span
                                key={role}
                                className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#102A43]"
                              >
                                {role}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {course.career.careerPreparation.length > 0 && (
                      <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                          Career Readiness &amp; Skill Preparation
                        </h3>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {course.career.careerPreparation.map((prep) => (
                            <li
                              key={prep}
                              className="flex items-start gap-2 text-xs sm:text-sm text-[#334155]"
                            >
                              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                              <span>{prep}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {course.career.placementDisclaimer && (
                      <p className="text-xs text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-3 leading-relaxed">
                        <strong className="text-[#102A43]">Career Disclaimer: </strong>
                        {course.career.placementDisclaimer}
                      </p>
                    )}
                  </div>
                )}

                {/* Assessment, Passing Criteria & Certification */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <GraduationCap className="w-5 h-5 text-[#174A85] shrink-0" />
                    <h2 className="text-xl font-bold text-[#102A43]">
                      Assessment, Passing Criteria &amp; Certification
                    </h2>
                  </div>

                  <div className="rounded-xl bg-[#F0F7FF] border border-[#BFDBFE] p-4 space-y-1.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                      Standard Examination &amp; Passing Policy
                    </p>
                    <p className="text-xs sm:text-sm text-[#102A43] leading-relaxed">
                      Learners must achieve a minimum of <strong>33% marks in each mandatory assessment stage</strong> and{' '}
                      <strong>≥33% overall aggregate</strong>, along with applicable fee clearance,
                      to qualify for their official <strong>QR-Verifiable Empower Educare Certificate</strong>.
                    </p>
                  </div>

                  {(lp.assessments || lp.finalPracticalExamination) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs sm:text-sm">
                      {lp.assessments && (
                        <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                            Assessments
                          </p>
                          <p className="mt-1 text-[#102A43] font-medium leading-relaxed">
                            {lp.assessments}
                          </p>
                        </div>
                      )}
                      {lp.finalPracticalExamination && (
                        <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                            Final Practical Examination
                          </p>
                          <p className="mt-1 text-[#102A43] font-medium leading-relaxed">
                            {lp.finalPracticalExamination}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {lp.certificationRequirements.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                        Course Certification Requirements
                      </h3>
                      <ul className="space-y-1.5">
                        {lp.certificationRequirements.map((req) => (
                          <li
                            key={req}
                            className="flex items-start gap-2 text-xs sm:text-sm text-[#334155]"
                          >
                            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                            <span>{req}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {lp.certificateEligibility && (
                    <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                      <strong className="text-[#102A43]">Certificate Eligibility: </strong>
                      {lp.certificateEligibility}
                    </p>
                  )}
                </div>

                {/* Course Policies */}
                {verifiedPolicyEntries.length > 0 && (
                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-4">
                    <h2 className="text-xl font-bold text-[#102A43]">
                      Course Access &amp; Academic Policies
                    </h2>
                    <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {verifiedPolicyEntries.map((policy) => (
                        <div
                          key={policy.label}
                          className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-1"
                        >
                          <dt className="text-xs font-bold text-[#174A85]">
                            {policy.label}
                          </dt>
                          <dd className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                            {policy.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {/* Course FAQs */}
                {course.faqs.length > 0 && (
                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-4">
                    <div className="flex items-center gap-2.5">
                      <HelpCircle className="w-5 h-5 text-[#174A85] shrink-0" />
                      <h2 className="text-xl font-bold text-[#102A43]">
                        Frequently Asked Questions
                      </h2>
                    </div>
                    <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl overflow-hidden">
                      {course.faqs.map((faq, idx) => {
                        const isOpen = openFaqIdx === idx;
                        return (
                          <div key={faq.question} className="bg-white">
                            <button
                              type="button"
                              onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                              aria-expanded={isOpen}
                              className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                            >
                              <span className="text-sm font-bold text-[#102A43]">
                                {faq.question}
                              </span>
                              {isOpen ? (
                                <ChevronUp className="w-4 h-4 text-[#174A85] shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
                              )}
                            </button>
                            {isOpen && (
                              <div className="px-5 pb-4 text-xs sm:text-sm text-[#475569] leading-relaxed">
                                {faq.answer}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================= CONTENT (SYLLABUS & PROJECTS) TAB PANEL ================= */}
            {activeTab === 'content' && (
              <div
                id="course-tab-content"
                role="tabpanel"
                aria-labelledby="tab-content"
                className="space-y-6 ee-reveal"
              >
                {/* Complete Module-by-Module Syllabus */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold text-[#102A43]">
                        Complete Module-by-Module Syllabus
                      </h2>
                      <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                        {modulesVerified
                          ? `${course.academic.modules.length} verified curriculum modules included in this course.`
                          : 'Detailed syllabus modules are confirmed at our Admission Desk.'}
                      </p>
                    </div>
                    {course.academic.modules.length > 1 && (
                      <button
                        type="button"
                        onClick={toggleAllModules}
                        className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#EEF2F6] text-xs font-bold text-[#174A85] cursor-pointer transition-colors"
                      >
                        {allModulesExpanded ? 'Collapse Modules' : 'Expand All Modules'}
                      </button>
                    )}
                  </div>

                  {course.academic.modules.length > 0 ? (
                    <div className="space-y-3">
                      {course.academic.modules.map((mod, idx) => {
                        const isOpen = Boolean(expandedModules[idx]);
                        const topicCount =
                          mod.topicGroups.length > 0
                            ? mod.topicGroups.length
                            : mod.topics.length;

                        return (
                          <div
                            key={`${mod.moduleNumber}-${mod.title}`}
                            className={`rounded-xl border transition-colors overflow-hidden ${
                              isOpen
                                ? 'border-[#174A85]/40 bg-white shadow-xs'
                                : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleModule(idx)}
                              aria-expanded={isOpen}
                              className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-[#0B1F3A] text-[#F6A45B] text-[11px] font-bold font-mono shrink-0 mt-0.5">
                                  M{String(mod.moduleNumber).padStart(2, '0')}
                                </span>
                                <div className="min-w-0">
                                  <h3 className="text-sm sm:text-base font-bold text-[#102A43] leading-snug">
                                    {mod.title}
                                  </h3>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#64748B]">
                                    {topicCount > 0 && (
                                      <span>
                                        {topicCount}{' '}
                                        {topicCount === 1 ? 'Topic Unit' : 'Topic Units'}
                                      </span>
                                    )}
                                    {mod.durationNote && <span>{mod.durationNote}</span>}
                                    {mod.projectsAndAssignments.length > 0 && (
                                      <span className="text-[#174A85] font-semibold">
                                        Includes Practical Projects
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              {isOpen ? (
                                <ChevronUp className="w-4 h-4 text-[#174A85] shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
                              )}
                            </button>

                            {isOpen && (
                              <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-[#F1F5F9] space-y-4">
                                {mod.description && (
                                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                                    {mod.description}
                                  </p>
                                )}

                                {mod.topicGroups.length > 0 && (
                                  <div className="space-y-3">
                                    {mod.topicGroups.map((group) => (
                                      <div
                                        key={group.topicTitle}
                                        className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2"
                                      >
                                        <p className="text-xs sm:text-sm font-bold text-[#102A43]">
                                          {group.topicTitle}
                                        </p>
                                        {group.subtopics.length > 0 && (
                                          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                            {group.subtopics.map((sub) => (
                                              <li
                                                key={sub}
                                                className="flex items-start gap-2 text-xs text-[#475569]"
                                              >
                                                <span
                                                  aria-hidden="true"
                                                  className="w-1.5 h-1.5 rounded-full bg-[#F97316] mt-1.5 shrink-0"
                                                />
                                                <span>{sub}</span>
                                              </li>
                                            ))}
                                          </ul>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {mod.topics.length > 0 && (
                                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {mod.topics.map((topic) => (
                                      <li
                                        key={topic}
                                        className="flex items-start gap-2 text-xs sm:text-sm text-[#334155]"
                                      >
                                        <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                                        <span>{topic}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}

                                {mod.practicalFocus && (
                                  <div className="rounded-lg bg-[#FFF7ED] border border-[#FED7AA] px-3.5 py-2.5 text-xs text-[#9A3412]">
                                    <strong>Practical Focus: </strong>
                                    {mod.practicalFocus}
                                  </div>
                                )}

                                {mod.practicalTraining.length > 0 && (
                                  <div className="space-y-1.5">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                                      Hands-On Practical Training
                                    </p>
                                    <ul className="space-y-1">
                                      {mod.practicalTraining.map((pt) => (
                                        <li
                                          key={pt}
                                          className="flex items-start gap-2 text-xs text-[#334155]"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                                          <span>{pt}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {mod.projectsAndAssignments.length > 0 && (
                                  <div className="space-y-1.5">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                                      Projects &amp; Assignments
                                    </p>
                                    <ul className="space-y-1">
                                      {mod.projectsAndAssignments.map((proj) => (
                                        <li
                                          key={proj}
                                          className="flex items-start gap-2 text-xs text-[#334155]"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5 text-[#F97316] shrink-0 mt-0.5" />
                                          <span>{proj}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {mod.aiIntegration.length > 0 && (
                                  <div className="rounded-lg bg-[#EEF2FF] border border-[#C7D2FE] p-3.5 space-y-1.5">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#3730A3] flex items-center gap-1.5">
                                      <Sparkles className="w-3.5 h-3.5" />
                                      AI Integration in This Module
                                    </p>
                                    <ul className="space-y-1">
                                      {mod.aiIntegration.map((ai) => (
                                        <li key={ai} className="text-xs text-[#312E81]">
                                          • {ai}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {mod.learningOutcomes.length > 0 && (
                                  <div className="pt-2 border-t border-[#F1F5F9] space-y-1">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                                      Module Outcomes
                                    </p>
                                    <ul className="space-y-1">
                                      {mod.learningOutcomes.map((lo) => (
                                        <li key={lo} className="text-xs text-[#475569]">
                                          ✓ {lo}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-[#64748B]">
                      Syllabus details for this course are confirmed at our Admission Desk.
                    </p>
                  )}
                </div>

                {/* Practical Training, Projects, AI Integration & Final Capstone */}
                {(course.academic.practicalTraining.length > 0 ||
                  course.academic.projects.length > 0 ||
                  course.academic.aiIntegrationSummary.length > 0 ||
                  course.academic.finalCapstone) && (
                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-5">
                    <h2 className="text-xl font-bold text-[#102A43]">
                      Practical Training, Projects &amp; Capstone
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {course.academic.practicalTraining.length > 0 && (
                        <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                            Practical Training Portfolio
                          </h3>
                          <ul className="space-y-1.5">
                            {course.academic.practicalTraining.map((item) => (
                              <li
                                key={item}
                                className="flex items-start gap-2 text-xs text-[#334155]"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {course.academic.projects.length > 0 && (
                        <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                            Applied Projects
                          </h3>
                          <ul className="space-y-1.5">
                            {course.academic.projects.map((proj) => (
                              <li
                                key={proj}
                                className="flex items-start gap-2 text-xs text-[#334155]"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#F97316] shrink-0 mt-0.5" />
                                <span>{proj}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {course.academic.aiIntegrationSummary.length > 0 && (
                      <div className="rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] p-4 space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#3730A3] flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4" />
                          AI Workflows &amp; Modern Productivity Tools
                        </h3>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {course.academic.aiIntegrationSummary.map((ai) => (
                            <li key={ai} className="text-xs text-[#312E81]">
                              • {ai}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {course.academic.finalCapstone && (
                      <div className="rounded-xl bg-[#0B1F3A] text-white p-5 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#F6A45B]">
                          Final Capstone Project
                        </p>
                        <p className="text-sm text-slate-100 leading-relaxed">
                          {course.academic.finalCapstone}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Verified Study Material Breakdown */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-7 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xl font-bold text-[#102A43]">
                        Study Material Breakdown
                      </h2>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Verified digital deliverables unlocked inside your authenticated Student
                        Portal &amp; Android App
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F0F7FF] border border-[#BFDBFE] text-[11px] font-bold text-[#174A85]">
                      <Lock className="w-3.5 h-3.5" />
                      Read-Only Student Vault
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div
                      className={`rounded-xl border p-4 flex items-start gap-3 ${
                        includesRecordedVideos
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : 'bg-[#F8FAFC] border-[#E2E8F0]'
                      }`}
                    >
                      {includesRecordedVideos ? (
                        <Video className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                      ) : (
                        <VideoOff className="w-5 h-5 text-[#64748B] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="text-xs font-bold text-[#102A43]">Recorded Videos</p>
                        <p
                          className={`text-xs mt-0.5 font-semibold ${
                            includesRecordedVideos ? 'text-emerald-700' : 'text-[#64748B]'
                          }`}
                        >
                          {renderMaterialStatusLabel(lp.recordedVideos)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex items-start gap-3">
                      <BookOpen className="w-5 h-5 text-[#174A85] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold text-[#102A43]">
                          Read-Only E-Books / PDFs
                        </p>
                        <p className="text-xs mt-0.5 text-[#334155]">
                          {renderMaterialStatusLabel(lp.ebooksReadOnly)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex items-start gap-3">
                      <FileText className="w-5 h-5 text-[#174A85] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold text-[#102A43]">
                          Read-Only Presentations (PPTs)
                        </p>
                        <p className="text-xs mt-0.5 text-[#334155]">
                          {renderMaterialStatusLabel(lp.pptsReadOnly)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-[#174A85] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold text-[#102A43]">
                          Assignments &amp; Practical Exercises
                        </p>
                        <p className="text-xs mt-0.5 text-[#334155]">
                          {lp.practicalExercises ?? renderMaterialStatusLabel(lp.assignments)}
                        </p>
                      </div>
                    </div>

                    {(() => {
                      const audioTopics = devPreviewStore.listCourseAudioTopicsPreview(
                        course.slug
                      );
                      return (
                        <div className="sm:col-span-2 rounded-xl bg-[#F8FBFF] border border-[#BFDBFE] p-4 flex items-start gap-3">
                          <Headphones className="w-5 h-5 text-[#174A85] shrink-0 mt-0.5" />
                          <div className="flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-bold text-[#102A43]">
                                Topic Audio Lessons (NotebookLM Audio)
                              </p>
                              <span className="rounded bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-0.5 text-[11px] font-semibold text-[#174A85]">
                                {audioTopics.length > 0
                                  ? `${audioTopics.length} Topic Audio${audioTopics.length === 1 ? '' : 's'} Ready in Student Portal`
                                  : 'Included inside Authenticated Student Portal'}
                              </span>
                            </div>
                            <p className="text-xs text-[#334155]">
                              Listen to bite-sized NotebookLM topic summaries and concept revision audios alongside E-Books, PPTs, and Video lectures after enrolment.
                            </p>
                            {audioTopics.length > 0 && (
                              <ul className="mt-2 space-y-1 text-xs text-[#102A43]">
                                {audioTopics.map((topic) => (
                                  <li
                                    key={topic.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-[#E2E8F0] px-3 py-1.5"
                                  >
                                    <span className="font-medium">{topic.title}</span>
                                    <span className="text-[11px] text-[#64748B]">
                                      {topic.durationMinutes
                                        ? `${topic.durationMinutes} min · `
                                        : ''}
                                      Enrolled Access
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Intellectual Property & White-Label Policy */}
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2.5 text-xs text-[#475569] leading-relaxed">
                    <p>
                      <strong className="text-[#102A43]">Student Study Material Policy: </strong>
                      {lp.studyMaterialPolicy.studentAccessPolicyNote}
                    </p>
                    <p>
                      <strong className="text-[#102A43]">
                        Institutional White-Label Materials (B2B):{' '}
                      </strong>
                      {lp.studyMaterialPolicy.whiteLabelPolicyNote}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/contact')}
                      className="text-xs font-bold text-[#174A85] hover:text-[#0B1F3A] hover:underline cursor-pointer"
                    >
                      Submit Institutional B2B Franchise Enquiry →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT STICKY ENROLLMENT CARD COLUMN (4 cols) */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 self-start space-y-5">
            {/* Primary Course Poster & Fee Card */}
            <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-lg overflow-hidden">
              {/* Top Course Poster Banner */}
              <CoursePosterBanner course={course} variant="card" />

              {/* Pricing & CTAs */}
              <div className="p-5 sm:p-6 space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#174A85]">
                      Verified Online Course Fee
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Owner Verified
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <p
                      className="text-3xl font-extrabold text-[#0B1F3A] tabular-nums tracking-tight"
                      data-testid="sidebar-online-fee"
                    >
                      {commercialVerified && onlineFeeLabel
                        ? `${onlineFeeLabel}/-`
                        : 'Confirm Fee'}
                    </p>
                    {commercialVerified && onlineFeeLabel && (
                      <span className="text-xs font-semibold text-[#64748B]">
                        One-Time Fee
                      </span>
                    )}
                  </div>

                  {course.commercial.paymentTerms && (
                    <p className="text-xs text-[#475569] leading-relaxed">
                      {course.commercial.paymentTerms}
                    </p>
                  )}
                </div>

                {/* Quick Verified Access Meta */}
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2 text-xs text-[#334155]">
                  {academicDurationLabel && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B]">Academic Duration</span>
                      <span className="font-bold text-[#102A43]">
                        {academicDurationLabel}
                      </span>
                    </div>
                  )}
                  {digitalAccessLine && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[#64748B] shrink-0">Digital Access</span>
                      <span className="font-semibold text-[#174A85] text-right">
                        {totalAccessLabel ?? digitalAccessLine}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#64748B]">Access Platform</span>
                    <span className="font-semibold text-[#102A43]">
                      Web Portal + Android App
                    </span>
                  </div>
                </div>

                {/* Primary CTA Stack */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/admissions?course=${course.slug}&source=course-detail`)
                    }
                    className="w-full py-3 px-4 rounded-xl text-sm font-bold text-center cursor-pointer transition-all shadow-sm ee-btn-orange"
                  >
                    Get This Course / Enroll Now
                  </button>

                  <a
                    href={whatsAppCourseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Enquire on WhatsApp ({BRAND_CONTACT.primaryWhatsApp.display})</span>
                  </a>

                  <button
                    type="button"
                    onClick={onOpenCareerQuiz}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#102A43] transition-colors cursor-pointer"
                  >
                    <Compass className="w-4 h-4 text-[#174A85]" />
                    <span>Check Fit with Career Assessment</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Separate Optional Classroom Training Card (Strict Fee Separation) */}
            <div
              className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-3.5 shadow-xs"
              data-testid="sidebar-optional-classroom-card"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#174A85] shrink-0" />
                  <h3 className="text-sm font-bold text-[#102A43]">
                    Optional Classroom Training
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#FFF7ED] border border-[#FED7AA] text-[10px] font-bold uppercase tracking-wider text-[#C2410C] shrink-0">
                  Billed Separately
                </span>
              </div>

              {classroom && classroom.available === true ? (
                <div className="space-y-3 text-xs">
                  <p className="text-[#475569] leading-relaxed">
                    Available strictly as an optional add-on at our{' '}
                    <strong className="text-[#102A43]">
                      {classroom.campusLocation ?? 'Varanasi Campus (Nichibagh)'}
                    </strong>
                    . Never auto-bundled with the Online Course Fee.
                  </p>

                  <dl className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
                    {classroomDurationLabel && (
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[#64748B]">Classroom Duration</dt>
                        <dd className="font-bold text-[#102A43]">
                          {classroomDurationLabel}
                        </dd>
                      </div>
                    )}
                    {classroomInstAmt &&
                      typeof classroom.installmentCount === 'number' &&
                      classroom.installmentCount > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-[#64748B]">Installment Plan</dt>
                          <dd className="font-bold text-[#102A43] tabular-nums">
                            {classroomInstAmt} × {classroom.installmentCount}
                          </dd>
                        </div>
                      )}
                    {classroomTotalLabel && (
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                        <dt className="font-semibold text-[#102A43]">
                          Optional Classroom Total
                        </dt>
                        <dd className="font-extrabold text-[#174A85] tabular-nums">
                          {classroomTotalLabel}/-
                        </dd>
                      </div>
                    )}
                    {combinedTotalLabel && (
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[#64748B]">
                          Combined Total (Online + Classroom)
                        </dt>
                        <dd className="font-bold text-[#102A43] tabular-nums">
                          {combinedTotalLabel}/-
                        </dd>
                      </div>
                    )}
                  </dl>

                  {classroom.paymentTermsNote && (
                    <p className="text-[11px] text-[#64748B] leading-relaxed">
                      {classroom.paymentTermsNote}
                    </p>
                  )}
                </div>
              ) : classroom && classroom.available === false ? (
                <div className="space-y-2 text-xs text-[#475569] leading-relaxed">
                  <p className="font-semibold text-[#102A43]">
                    Online Self-Paced Digital Course — No Classroom Fee Required
                  </p>
                  <p>
                    {classroom.paymentTermsNote ??
                      'This program is delivered 100% online via Empower Educare Student Portal and Android App.'}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#64748B] leading-relaxed">
                  {NOT_ANNOUNCED}
                </p>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Read-Only Free Course Preview Sample Modal (Zero Print / Zero Public PDF Download) */}
      {showFreePreviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="free-preview-modal-title"
          data-testid="free-preview-modal"
          onClick={() => setShowFreePreviewModal(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden ee-reveal select-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-5 py-4 bg-[#0B1F3A] text-white">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#F6A45B]">
                  Free Course Preview (Read-Only Sample)
                </p>
                <h2
                  id="free-preview-modal-title"
                  className="text-sm sm:text-base font-bold text-white truncate"
                >
                  {resolvedPreviewTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowFreePreviewModal(false)}
                aria-label="Close free course preview"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                <p className="text-xs font-bold text-[#102A43]">{course.name}</p>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F0F7FF] border border-[#BFDBFE] text-[10px] font-bold text-[#174A85]">
                  <Lock className="w-3 h-3" />
                  Protected Sample Preview
                </span>
              </div>

              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 sm:p-5 text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                {resolvedPreviewBody}
              </div>

              {firstModule && (
                <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                    Included Syllabus Snapshot · Module {firstModule.moduleNumber}
                  </p>
                  <p className="text-sm font-bold text-[#102A43]">{firstModule.title}</p>
                  {firstModule.topicGroups.length > 0 && (
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#475569]">
                      {firstModule.topicGroups.map((g) => (
                        <li key={g.topicTitle} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                          <span>{g.topicTitle}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#64748B]">
                Full E-Books, PPTs{includesRecordedVideos ? ', Videos' : ''} &amp; Assessments unlock inside the Student Portal.
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowFreePreviewModal(false);
                  navigate(`/admissions?course=${course.slug}&source=free-preview`);
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ee-btn-orange"
              >
                Enroll Now to Unlock All Modules
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { PlayCircle, Scale, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CareerYatraSpecialCard } from '../components/CareerYatraSpecialCard';
import { CourseComparisonModal } from '../components/CourseComparisonModal';
import { CourseVideoOverviewModal } from '../components/CourseVideoOverviewModal';
import {
  buildCourseJsonLd,
  fetchPublishedPublicCourseBySlug,
  fetchPublishedPublicCourses,
  formatDuration,
  formatInr,
  getPublicCourseBySlug,
  hasVerifiedCommercialInfo,
  hasVerifiedModuleOutline,
  listPublicCourseCategories,
  listPublicCourses,
} from '../services/courseService';
import { CourseMasterRecord } from '../types/courseMaster';
import {
  resolveCoursePromoVideoUrl,
  splitCourseDisplayTitle,
} from '../utils/courseMedia';
import { CourseDetailPage } from './CourseDetailPage';

interface CoursesPageProps {
  selectedSlug?: string;
  navigate: (path: string) => void;
  onOpenCareerQuiz: () => void;
}

type DetailsFilter = 'All' | 'verified' | 'updating';
type DurationFilter = 'All' | 'up-to-6' | '7-to-12';
type FeeFilter = 'All' | 'under-3k' | '3k-to-5k' | 'above-5k';

const NOT_ANNOUNCED = 'Not yet announced';

function formatCompactClassroomFee(course: CourseMasterRecord): string {
  const classroom = course.commercial.optionalClassroom;
  if (!classroom) return NOT_ANNOUNCED;
  if (classroom.available === false) return 'Not Required';
  if (classroom.available !== true) return NOT_ANNOUNCED;
  const instAmt = formatInr(classroom.installmentAmountInr);
  const total = formatInr(classroom.totalClassroomFeeInr);
  const count = classroom.installmentCount;
  if (instAmt && typeof count === 'number' && count > 0 && total) {
    return `${instAmt} × ${count} = ${total}`;
  }
  if (total) return total;
  if (instAmt) return `${instAmt}/month`;
  return NOT_ANNOUNCED;
}

export function CoursesPage({
  selectedSlug,
  navigate,
  onOpenCareerQuiz,
}: CoursesPageProps) {
  const [liveCourses, setLiveCourses] = useState<
    readonly CourseMasterRecord[] | null
  >(null);
  const [liveSelectedCourse, setLiveSelectedCourse] =
    useState<CourseMasterRecord | null>(null);

  const publicCourses = useMemo(
    () => liveCourses ?? listPublicCourses(),
    [liveCourses]
  );

  const approvedCategories = useMemo(() => {
    const base = listPublicCourseCategories();
    if (!liveCourses) return base;
    const map = new Map<string, (typeof base)[number]>();
    for (const c of liveCourses) {
      if (c.category && c.category.approved) {
        map.set(c.category.id, c.category);
      }
    }
    return map.size > 0 ? Array.from(map.values()) : base;
  }, [liveCourses]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchPublishedPublicCourses({ signal: controller.signal }).then(
      (courses) => {
        if (courses && courses.length > 0) {
          setLiveCourses(courses);
        }
      }
    );
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selectedSlug) {
      setLiveSelectedCourse(null);
      return;
    }
    const controller = new AbortController();
    void fetchPublishedPublicCourseBySlug(selectedSlug, {
      signal: controller.signal,
    }).then((resolved) => {
      if (!resolved) {
        setLiveSelectedCourse(null);
        return;
      }
      setLiveSelectedCourse(resolved.course);
      if (
        resolved.matchedViaAlias &&
        resolved.canonicalSlug &&
        resolved.canonicalSlug !== selectedSlug
      ) {
        navigate(`/courses/${resolved.canonicalSlug}`);
      }
    });
    return () => controller.abort();
  }, [selectedSlug, navigate]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('All');
  const [detailsFilter, setDetailsFilter] = useState<DetailsFilter>('All');
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('All');
  const [feeFilter, setFeeFilter] = useState<FeeFilter>('All');
  const [classroomConfirmedOnly, setClassroomConfirmedOnly] = useState(false);
  const [aiOnly, setAiOnly] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [videoModalCourse, setVideoModalCourse] = useState<{
    readonly name: string;
    readonly slug: string;
    readonly youtubePreviewUrl: string;
  } | null>(null);

  const selectedCourse = useMemo(() => {
    if (!selectedSlug) return undefined;
    if (
      liveSelectedCourse &&
      (liveSelectedCourse.slug === selectedSlug ||
        liveSelectedCourse.legacySlugs.includes(selectedSlug))
    ) {
      return liveSelectedCourse;
    }
    return (
      publicCourses.find(
        (c) => c.slug === selectedSlug || c.legacySlugs.includes(selectedSlug)
      ) ?? getPublicCourseBySlug(selectedSlug)
    );
  }, [selectedSlug, liveSelectedCourse, publicCourses]);

  // Inject clean Schema.org Course JSON-LD using verified fields only
  useEffect(() => {
    const scriptId = 'ee-course-jsonld';
    const existing = document.getElementById(scriptId);
    if (!selectedCourse) {
      existing?.remove();
      return;
    }
    const script =
      (existing as HTMLScriptElement | null) ?? document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(buildCourseJsonLd(selectedCourse));
    if (!existing) {
      document.head.appendChild(script);
    }
    return () => {
      document.getElementById(scriptId)?.remove();
    };
  }, [selectedCourse]);

  const verifiedCount = useMemo(
    () =>
      publicCourses.filter(
        (c) => hasVerifiedCommercialInfo(c) || hasVerifiedModuleOutline(c)
      ).length,
    [publicCourses]
  );

  const updatingCount = publicCourses.length - verifiedCount;

  const filteredCourses = useMemo(() => {
    return publicCourses.filter((c) => {
      if (selectedCategoryId !== 'All' && c.category?.id !== selectedCategoryId) {
        return false;
      }

      const isVerifiedSummary =
        hasVerifiedCommercialInfo(c) || hasVerifiedModuleOutline(c);
      if (detailsFilter === 'verified' && !isVerifiedSummary) return false;
      if (detailsFilter === 'updating' && isVerifiedSummary) return false;

      if (aiOnly && c.aiPowered !== true) return false;
      if (classroomConfirmedOnly && c.commercial.optionalClassroom?.available !== true) {
        return false;
      }

      // Null-safe duration filter: null durations are NEVER coerced to 0
      if (durationFilter !== 'All') {
        const months = c.academic.durationMonths;
        if (months === null) return false;
        if (durationFilter === 'up-to-6' && months > 6) return false;
        if (durationFilter === '7-to-12' && (months < 7 || months > 12)) return false;
      }

      // Null-safe online fee filter: null fees are NEVER treated as ₹0
      if (feeFilter !== 'All') {
        const fee = c.commercial.onlineCourseFeeInr;
        if (fee === null) return false;
        if (feeFilter === 'under-3k' && fee >= 3000) return false;
        if (feeFilter === '3k-to-5k' && (fee < 3000 || fee > 5000)) return false;
        if (feeFilter === 'above-5k' && fee <= 5000) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const moduleText = c.academic.modules
          .map((m) =>
            [
              m.title,
              ...m.topics,
              ...m.topicGroups.flatMap((tg) => [tg.topicTitle, ...tg.subtopics]),
            ].join(' ')
          )
          .join(' ');
        const haystack = [
          c.name,
          c.fullForm ?? '',
          c.code ?? '',
          c.slug,
          c.tagline ?? '',
          moduleText,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    publicCourses,
    selectedCategoryId,
    detailsFilter,
    durationFilter,
    feeFilter,
    classroomConfirmedOnly,
    aiOnly,
    searchQuery,
  ]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const hasNumericFilterActive = durationFilter !== 'All' || feeFilter !== 'All';

  // INVALID COURSE SLUG — EXPLICIT NOT-FOUND STATE (NEVER FALLS BACK SILENTLY)
  if (selectedSlug && !selectedCourse) {
    return (
      <div className="bg-[#F8FAFC] py-20 ee-reveal">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 text-center space-y-5">
          <p className="font-mono text-xs font-semibold text-[#174A85]">
            Course Not Found · /courses/{selectedSlug}
          </p>
          <h1 className="text-3xl font-bold text-[#174A85]">
            We Could Not Find That Course
          </h1>
          <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">
            The course URL you requested does not match an active program in the Empower Educare
            official course catalogue. Browse all {publicCourses.length} official courses or use
            the Free Career Assessment to explore matching programs.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/courses')}
              className="px-5 py-2.5 text-sm font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange"
            >
              Browse All {publicCourses.length} Courses
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-outline"
            >
              Return to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // DEDICATED RICH EDTECH COURSE DETAIL PAGE
  if (selectedCourse) {
    return (
      <CourseDetailPage
        course={selectedCourse}
        totalCourseCount={publicCourses.length}
        navigate={navigate}
        onOpenCareerQuiz={onOpenCareerQuiz}
      />
    );
  }

  // COURSE CATALOGUE LISTING ENGINE (ALL 20 OFFICIAL COURSES IN EXACT REGISTRY ORDER)
  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section className="bg-white border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-[#174A85]">
            <span className="w-8 h-1 bg-[#F6A45B] rounded-full shrink-0" aria-hidden="true" />
            <span>Official Central Course Master · {publicCourses.length} Registered Programs</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#174A85]">
            All Official Empower Educare Courses
          </h1>
          <p className="text-base text-[#64748B] max-w-2xl leading-relaxed">
            Explore all {publicCourses.length} official courses in Empower Educare’s Central Course
            Master. Where verified commercial information is published, Online Course Fees and
            Optional Classroom Training fees are always displayed separately.
          </p>
          <p className="text-xs text-[#102A43] bg-[#F6A45B]/15 border border-[#F6A45B] rounded-lg px-4 py-2.5 max-w-3xl leading-relaxed">
            <strong>Catalogue Verification Status:</strong> {verifiedCount} programs currently
            display owner-verified fee schedules and module outlines
            {updatingCount > 0
              ? `, while detailed syllabi and commercial schedules for ${updatingCount} programs are being updated. Unannounced information is explicitly marked and never estimated.`
              : ' — 100% owner-verified fees, durations, and module syllabi.'}
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Featured Special Category Card — Career Yatra: From Confusion to Clarity */}
        <CareerYatraSpecialCard navigate={navigate} variant="courses" />

        {/* Search + Null-Safe Filters (No Unapproved Categories) */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Render category tabs ONLY when owner-approved categories exist */}
            {approvedCategories.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('All')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selectedCategoryId === 'All'
                      ? 'bg-[#F6A45B] text-[#102A43] shadow-xs font-bold'
                      : 'text-[#174A85] hover:text-[#102A43] hover:bg-white'
                  }`}
                >
                  All
                </button>
                {approvedCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      selectedCategoryId === cat.id
                        ? 'bg-[#F6A45B] text-[#102A43] shadow-xs font-bold'
                        : 'text-[#174A85] hover:text-[#102A43] hover:bg-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg">
                {(
                  [
                    { value: 'All', label: `All Courses (${publicCourses.length})` },
                    { value: 'verified', label: `Verified Details (${verifiedCount})` },
                    { value: 'updating', label: `Details Being Updated (${updatingCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setDetailsFilter(tab.value)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      detailsFilter === tab.value
                        ? 'bg-[#F6A45B] text-[#102A43] shadow-xs font-bold'
                        : 'text-[#174A85] hover:text-[#102A43] hover:bg-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search official course name (e.g., CAE, ADCA, TallyPrime)..."
                aria-label="Search official courses"
                className="w-full pl-9 pr-3 py-2 text-sm text-[#102A43] placeholder:text-[#64748B] bg-white border border-[#E5E7EB] rounded-lg focus:border-[#174A85]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[#E5E7EB]">
            <select
              value={durationFilter}
              onChange={(e) => setDurationFilter(e.target.value as DurationFilter)}
              aria-label="Filter by verified academic duration"
              className="px-3 py-2 text-xs font-medium text-[#102A43] bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg"
            >
              <option value="All">Academic Duration: Any</option>
              <option value="up-to-6">Up to 6 Months (Verified)</option>
              <option value="7-to-12">7–12 Months (Verified)</option>
            </select>

            <select
              value={feeFilter}
              onChange={(e) => setFeeFilter(e.target.value as FeeFilter)}
              aria-label="Filter by verified online course fee"
              className="px-3 py-2 text-xs font-medium text-[#102A43] bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg"
            >
              <option value="All">Online Course Fee: Any</option>
              <option value="under-3k">Under ₹3,000 (Verified)</option>
              <option value="3k-to-5k">₹3,000 – ₹5,000 (Verified)</option>
              <option value="above-5k">Above ₹5,000 (Verified)</option>
            </select>

            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#102A43] bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={classroomConfirmedOnly}
                onChange={(e) => setClassroomConfirmedOnly(e.target.checked)}
                className="accent-[#174A85]"
              />
              Optional Classroom Verified
            </label>

            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#102A43] bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={aiOnly}
                onChange={(e) => setAiOnly(e.target.checked)}
                className="accent-[#174A85]"
              />
              AI-Powered Designated Only
            </label>
          </div>

          {hasNumericFilterActive && (
            <p className="text-xs text-[#64748B]">
              Numeric duration and fee filters apply only to courses with owner-verified figures;
              courses with unannounced fees or durations are excluded rather than treated as zero.
            </p>
          )}
        </div>

        {/* Comparison Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
          <p className="font-mono tabular-nums">
            Showing {filteredCourses.length} of {publicCourses.length} official courses
          </p>
          <div className="flex items-center gap-3">
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="text-[#174A85] hover:text-[#102A43] font-medium cursor-pointer"
              >
                Clear ({compareIds.length})
              </button>
            )}
            <button
              type="button"
              disabled={compareIds.length < 2}
              onClick={() => setShowCompareModal(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                compareIds.length >= 2
                  ? 'cursor-pointer ee-btn-orange'
                  : 'bg-[#E5E7EB] text-[#64748B] cursor-not-allowed'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              Compare Selected ({compareIds.length}/3)
            </button>
          </div>
        </div>

        {/* Courses Grid */}
        {filteredCourses.length === 0 ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-12 text-center space-y-4">
            <p className="text-base font-semibold text-[#102A43]">
              No courses match your active filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('All');
                setDetailsFilter('All');
                setDurationFilter('All');
                setFeeFilter('All');
                setClassroomConfirmedOnly(false);
                setAiOnly(false);
                setSearchQuery('');
              }}
              className="px-4 py-2 text-xs font-bold rounded-lg cursor-pointer ee-btn-orange"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCourses.map((course) => {
              const isSelectedForCompare = compareIds.includes(course.id);
              const commercialVerified = hasVerifiedCommercialInfo(course);
              const durationLabel = formatDuration(course.academic.durationMonths);
              const onlineFeeLabel = formatInr(course.commercial.onlineCourseFeeInr);
              const classroomSummaryCompact = formatCompactClassroomFee(course);
              const cardVideoUrl = resolveCoursePromoVideoUrl(course);
              const { shortTitle, parentheticalSubtitle } = splitCourseDisplayTitle(
                course.name,
                course.fullForm
              );

              return (
                <article
                  key={course.id}
                  className={`bg-white border rounded-xl p-6 flex flex-col justify-between ee-card-interactive ${
                    isSelectedForCompare
                      ? 'border-[#F6A45B] ring-2 ring-[#F6A45B]/50 bg-[#F6A45B]/6'
                      : 'border-[#E5E7EB]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-semibold text-[#174A85]">
                          {String(course.catalogOrder).padStart(2, '0')}.
                        </span>
                        <span
                          className={
                            commercialVerified
                              ? 'text-[#174A85] font-semibold truncate'
                              : 'text-[#64748B] truncate'
                          }
                        >
                          {commercialVerified ? 'Verified Details' : 'Details Being Updated'}
                        </span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#102A43] font-medium shrink-0">
                        <input
                          type="checkbox"
                          checked={isSelectedForCompare}
                          onChange={() => toggleCompare(course.id)}
                          className="accent-[#174A85]"
                        />
                        <span>Compare</span>
                      </label>
                    </div>

                    <h2 className="text-lg font-bold text-[#102A43] leading-snug">
                      <button
                        type="button"
                        onClick={() => navigate(`/courses/${course.slug}`)}
                        className="text-left hover:text-[#174A85] transition-colors cursor-pointer"
                      >
                        {shortTitle}
                      </button>
                    </h2>

                    {parentheticalSubtitle ? (
                      <p className="text-sm text-[#64748B] leading-relaxed">
                        {parentheticalSubtitle}
                      </p>
                    ) : (
                      <p className="text-xs text-[#64748B] leading-relaxed">
                        {course.shortDescription ??
                          'Official course listing — detailed syllabus, duration, and fee schedule are being updated.'}
                      </p>
                    )}

                    <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>
                        Duration:{' '}
                        <strong
                          className={
                            durationLabel ? 'text-[#102A43] font-semibold' : 'font-normal'
                          }
                        >
                          {durationLabel ?? NOT_ANNOUNCED}
                        </strong>
                      </span>
                      {course.academic.moduleCount !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{course.academic.moduleCount} Modules</span>
                        </>
                      )}
                      {course.aiPowered === true && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#174A85] font-medium">AI-Powered</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-[#E5E7EB] space-y-4">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-[#64748B] block">Online Course Fee</span>
                        {onlineFeeLabel ? (
                          <span className="text-base font-bold font-mono tabular-nums text-[#102A43]">
                            {onlineFeeLabel}
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-[#64748B]">
                            {NOT_ANNOUNCED}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Optional Classroom</span>
                        {classroomSummaryCompact === 'Not Required' ? (
                          <span className="text-xs font-semibold text-[#0B1F3A] block mt-0.5">
                            Not Required
                          </span>
                        ) : classroomSummaryCompact !== NOT_ANNOUNCED ? (
                          <span className="text-xs font-semibold font-mono tabular-nums text-[#174A85] leading-snug block mt-0.5">
                            {classroomSummaryCompact}
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-[#64748B]">
                            {NOT_ANNOUNCED}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#64748B]">
                        {course.digitalAccess.totalAccessMonths !== null
                          ? `Access: ${
                              course.academic.durationLabel === '45 Days' &&
                              course.digitalAccess.totalAccessMonths === 3 &&
                              course.digitalAccess.additionalAccessMonths === 1.5
                                ? '90 Days'
                                : formatDuration(course.digitalAccess.totalAccessMonths)
                            }`
                          : 'Catalogue Entry'}
                      </span>
                      <div className="flex items-center gap-2">
                        {cardVideoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setVideoModalCourse({
                                name: course.name,
                                slug: course.slug,
                                youtubePreviewUrl: cardVideoUrl,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-[#0B1F3A] bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#F97316]/45 rounded-lg cursor-pointer whitespace-nowrap transition-colors"
                          >
                            <PlayCircle className="w-3.5 h-3.5 text-[#EA580C]" />
                            <span>Watch Overview</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/courses/${course.slug}`)}
                          className="px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-blue"
                        >
                          Course Details
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {showCompareModal && (
        <CourseComparisonModal
          courses={publicCourses.filter((c) => compareIds.includes(c.id))}
          onClose={() => setShowCompareModal(false)}
          onViewCourse={(slug) => navigate(`/courses/${slug}`)}
        />
      )}

      {videoModalCourse && (
        <CourseVideoOverviewModal
          courseName={videoModalCourse.name}
          courseSlug={videoModalCourse.slug}
          youtubePreviewUrl={videoModalCourse.youtubePreviewUrl}
          onClose={() => setVideoModalCourse(null)}
          onViewDetails={(slug) => navigate(`/courses/${slug}`)}
        />
      )}
    </div>
  );
}

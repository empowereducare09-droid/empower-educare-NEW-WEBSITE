import {
  Award,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Image as ImageIcon,
  Lock,
  Play,
  PlayCircle,
  Smartphone,
  X,
  Youtube,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { BRAND_LINKS } from '../../data/brandConfig';
import type { CourseMasterRecord } from '../../types/courseMaster';
import {
  hasCourseRecordedVideos,
  parseYouTubePreviewUrl,
  resolveCoursePromoVideoUrl,
} from '../../utils/courseMedia';
import { CourseVideoOverviewModal } from '../CourseVideoOverviewModal';
import { CoursePosterBanner } from './CoursePosterBanner';

export interface CourseMediaGalleryProps {
  readonly course: CourseMasterRecord;
  readonly navigate: (path: string) => void;
}

type ActiveMediaModal = 'poster' | 'promo-video' | 'student-guide' | null;

export function CourseMediaGallery({
  course,
  navigate,
}: CourseMediaGalleryProps) {
  const [activeModal, setActiveModal] = useState<ActiveMediaModal>(null);
  const [promoThumbFailed, setPromoThumbFailed] = useState(false);
  const [guideThumbFailed, setGuideThumbFailed] = useState(false);

  const promoVideoUrl = resolveCoursePromoVideoUrl(course);
  const parsedPromoVideo = parseYouTubePreviewUrl(promoVideoUrl);
  const promoThumbUrl =
    parsedPromoVideo.valid && parsedPromoVideo.videoId && !promoThumbFailed
      ? `https://i.ytimg.com/vi/${parsedPromoVideo.videoId}/hqdefault.jpg`
      : null;

  const studentGuideVideoUrl =
    course.studentGuideYoutubeUrl ?? course.studentGuideVideoUrl ?? null;
  const parsedStudentGuide = parseYouTubePreviewUrl(studentGuideVideoUrl);
  const guideThumbUrl =
    parsedStudentGuide.valid && parsedStudentGuide.videoId && !guideThumbFailed
      ? `https://i.ytimg.com/vi/${parsedStudentGuide.videoId}/hqdefault.jpg`
      : null;

  const hasRecordedVideos =
    course.hasRecordedVideos !== undefined
      ? course.hasRecordedVideos
      : hasCourseRecordedVideos(course.learningPackage.recordedVideos);

  useEffect(() => {
    setPromoThumbFailed(false);
    setGuideThumbFailed(false);
  }, [course.id, promoVideoUrl, studentGuideVideoUrl]);

  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal]);

  return (
    <section aria-label="Course Media Preview Gallery" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
          Course Media &amp; Student Experience Preview
        </h2>
        <span className="text-[11px] font-medium text-[#64748B]">
          Click any card to preview
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Official Course Poster */}
        <button
          type="button"
          onClick={() => setActiveModal('poster')}
          data-testid="media-gallery-poster-card"
          className="group text-left rounded-xl bg-white border border-[#E2E8F0] hover:border-[#174A85] shadow-xs hover:shadow-md transition-all overflow-hidden cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#174A85]"
        >
          <div className="relative overflow-hidden">
            <CoursePosterBanner
              course={course}
              variant="thumbnail"
              className="group-hover:scale-[1.03] transition-transform duration-300"
            />
            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0B1F3A]/85 text-[10px] font-semibold text-white">
              <ImageIcon className="w-3 h-3 text-[#F6A45B]" />
              Preview
            </span>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#102A43] truncate">
                Official Course Poster
              </p>
              <p className="text-[11px] text-[#64748B] truncate">
                Program highlights &amp; mode
              </p>
            </div>
            <ImageIcon className="w-4 h-4 text-[#174A85] shrink-0" />
          </div>
        </button>

        {/* Card 2: Course Overview Video Thumbnail */}
        <button
          type="button"
          onClick={() => setActiveModal('promo-video')}
          data-testid="media-gallery-video-card"
          className="group text-left rounded-xl bg-white border border-[#E2E8F0] hover:border-[#174A85] shadow-xs hover:shadow-md transition-all overflow-hidden cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#174A85]"
        >
          <div className="relative aspect-16/9 w-full overflow-hidden bg-gradient-to-br from-[#0B1F3A] via-[#13335C] to-[#174A85] flex flex-col items-center justify-center p-3 text-white">
            {promoThumbUrl ? (
              <>
                <img
                  src={promoThumbUrl}
                  alt={`${course.name} YouTube overview thumbnail`}
                  referrerPolicy="no-referrer"
                  onError={() => setPromoThumbFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/85 via-[#0B1F3A]/35 to-[#0B1F3A]/20"
                />
              </>
            ) : (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.08]"
                style={{
                  backgroundImage:
                    'linear-gradient(135deg, #ffffff 1px, transparent 1px)',
                  backgroundSize: '18px 18px',
                }}
              />
            )}
            <span className="relative z-10 w-11 h-11 rounded-full bg-[#F6A45B] text-[#0B1F3A] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </span>
            <span className="relative z-10 mt-2 px-2 py-0.5 rounded bg-[#0B1F3A]/80 border border-white/20 text-[10px] font-semibold tracking-wide text-slate-100">
              {promoVideoUrl ? 'Watch Course Preview' : 'Official YouTube Preview'}
            </span>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#102A43] truncate">
                Course Overview Video
              </p>
              <p className="text-[11px] text-[#64748B] truncate">
                {promoVideoUrl
                  ? 'Privacy-enhanced YouTube player'
                  : 'Empower Educare YouTube desk'}
              </p>
            </div>
            <PlayCircle className="w-4 h-4 text-[#F97316] shrink-0" />
          </div>
        </button>

        {/* Card 3: Student Learning & App Guide */}
        <button
          type="button"
          onClick={() => setActiveModal('student-guide')}
          data-testid="media-gallery-guide-card"
          className="group text-left rounded-xl bg-white border border-[#E2E8F0] hover:border-[#174A85] shadow-xs hover:shadow-md transition-all overflow-hidden cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#174A85]"
        >
          <div className="relative aspect-16/9 w-full overflow-hidden bg-gradient-to-br from-[#0F294A] via-[#164E63] to-[#0B1F3A] flex flex-col items-center justify-center p-3 text-white">
            {guideThumbUrl ? (
              <>
                <img
                  src={guideThumbUrl}
                  alt={`${course.name} student learning guide video thumbnail`}
                  referrerPolicy="no-referrer"
                  onError={() => setGuideThumbFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/85 via-[#0B1F3A]/35 to-[#0B1F3A]/20"
                />
                <span className="relative z-10 w-11 h-11 rounded-full bg-[#F6A45B] text-[#0B1F3A] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </span>
              </>
            ) : (
              <div className="relative z-10 flex items-center gap-2">
                <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Smartphone className="w-5 h-5 text-[#F6A45B]" />
                </span>
                <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <GraduationCap className="w-5 h-5 text-sky-300" />
                </span>
              </div>
            )}
            <span className="relative z-10 mt-2 px-2 py-0.5 rounded bg-[#0B1F3A]/80 border border-white/20 text-[10px] font-semibold tracking-wide text-slate-100">
              {guideThumbUrl ? 'Watch Student Guide' : 'Portal + Android App Guide'}
            </span>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#102A43] truncate">
                Student Learning &amp; App Guide
              </p>
              <p className="text-[11px] text-[#64748B] truncate">
                {guideThumbUrl
                  ? 'Watch how online study & exams work'
                  : 'How online study & exams work'}
              </p>
            </div>
            <Smartphone className="w-4 h-4 text-[#174A85] shrink-0" />
          </div>
        </button>
      </div>

      {/* Modal 1: Full Course Poster Preview */}
      {activeModal === 'poster' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-poster-modal-title"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden ee-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-[#0B1F3A] text-white">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#F6A45B]">
                  Official Empower Educare Course Poster
                </p>
                <h3
                  id="course-poster-modal-title"
                  className="text-sm sm:text-base font-bold text-white truncate"
                >
                  {course.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close course poster preview"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <CoursePosterBanner course={course} variant="full" />
            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#64748B]">
                Empower Educare India Pvt. Ltd. · Verified Program Overview
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  navigate(`/admissions?course=${course.slug}&source=poster-preview`);
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ee-btn-orange"
              >
                Get This Course / Enroll Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2A: Privacy-Enhanced YouTube Player when course promoVideoUrl exists */}
      {activeModal === 'promo-video' && promoVideoUrl && (
        <CourseVideoOverviewModal
          courseName={course.name}
          courseSlug={course.slug}
          youtubePreviewUrl={promoVideoUrl}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Modal 2B: Official YouTube Channel Preview when specific course video is not yet linked */}
      {activeModal === 'promo-video' && !promoVideoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-youtube-fallback-title"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden ee-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-5 py-4 bg-[#0B1F3A] text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <Youtube className="w-5 h-5 text-[#F6A45B] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#F6A45B]">
                    Course Video Preview
                  </p>
                  <h3
                    id="course-youtube-fallback-title"
                    className="text-sm sm:text-base font-bold text-white truncate"
                  >
                    {course.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close course video preview modal"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-[#334155] leading-relaxed">
                Explore official Empower Educare teaching demos, faculty walkthroughs, and career
                guidance sessions on our verified YouTube channel.
              </p>
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2 text-xs text-[#334155]">
                <p className="font-bold text-[#102A43]">
                  What’s included inside this course after enrollment:
                </p>
                <ul className="space-y-1.5">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>
                      {hasRecordedVideos
                        ? 'Structured Recorded Video Lectures available inside the Student Portal & Android App.'
                        : 'Structured Self-Paced Digital Study Format (Read-Only E-Books, PPTs & Guided Assignments — Recorded Videos Not Included).'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>
                      Read-Only E-Books &amp; Presentations protected via Empower Educare Student Vault.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>
                      Verified Online Assessments &amp; QR-Verifiable Certificate upon clearing passing criteria.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <a
                  href={BRAND_LINKS.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors"
                >
                  <Youtube className="w-4 h-4" />
                  Visit Official YouTube Channel
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    navigate(`/admissions?course=${course.slug}&source=video-preview`);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ee-btn-orange"
                >
                  Enquire / Enroll Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3A: Student Guide YouTube Video if configured */}
      {activeModal === 'student-guide' &&
        parsedStudentGuide.valid &&
        studentGuideVideoUrl && (
          <CourseVideoOverviewModal
            courseName={`${course.name} — Student Learning & App Guide`}
            courseSlug={course.slug}
            youtubePreviewUrl={studentGuideVideoUrl}
            onClose={() => setActiveModal(null)}
          />
        )}

      {/* Modal 3B: Interactive Student Learning & Android App Guide Modal */}
      {activeModal === 'student-guide' && !parsedStudentGuide.valid && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-guide-modal-title"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden ee-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-5 py-4 bg-[#0B1F3A] text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <Smartphone className="w-5 h-5 text-[#F6A45B] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#F6A45B]">
                    Student Learning &amp; Android App Guide
                  </p>
                  <h3
                    id="student-guide-modal-title"
                    className="text-sm sm:text-base font-bold text-white truncate"
                  >
                    How You Learn with Empower Educare
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close student learning guide modal"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
                  <Smartphone className="w-5 h-5 text-[#174A85]" />
                  <p className="text-xs font-bold text-[#102A43]">
                    1. Web Portal + Android App
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    Log in with your permanent Student ID across the Empower Educare Web Portal or
                    our official Google Play Android App.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
                  <Lock className="w-5 h-5 text-[#174A85]" />
                  <p className="text-xs font-bold text-[#102A43]">
                    2. Protected Study Vault
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    Access verified Read-Only E-Books, PPTs{hasRecordedVideos ? ', and Recorded Video Lectures' : ''} securely throughout your digital validity period.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
                  <Award className="w-5 h-5 text-[#174A85]" />
                  <p className="text-xs font-bold text-[#102A43]">
                    3. Assessments &amp; QR Certificate
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    Clear mandatory assessments (min. 33% per stage &amp; overall) and fee
                    requirements to unlock your QR-verifiable certificate.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#F0F7FF] border border-[#BFDBFE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#102A43]">
                    Official Empower Educare Android App
                  </p>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    Package ID: <span className="font-mono">co.learnol.gsmor</span> · Learn on mobile anytime
                  </p>
                </div>
                <a
                  href={BRAND_LINKS.androidApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#174A85] hover:bg-[#102A43] text-white transition-colors whitespace-nowrap"
                >
                  Open on Google Play
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    navigate('/student/login');
                  }}
                  className="text-xs font-semibold text-[#174A85] hover:text-[#102A43] hover:underline cursor-pointer"
                >
                  Already enrolled? Go to Student Portal Login →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    navigate(`/admissions?course=${course.slug}&source=student-guide`);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ee-btn-orange"
                >
                  Get This Course / Enroll Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

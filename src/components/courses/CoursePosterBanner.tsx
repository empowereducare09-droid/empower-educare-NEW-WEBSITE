import { BookOpen, Clock, Layers, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatDuration } from '../../services/courseService';
import type { CourseMasterRecord } from '../../types/courseMaster';
import {
  hasCourseRecordedVideos,
  validateCourseBannerImageUrl,
} from '../../utils/courseMedia';

export interface CoursePosterBannerProps {
  readonly course: CourseMasterRecord;
  readonly variant?: 'card' | 'thumbnail' | 'full';
  readonly className?: string;
}

interface PosterTheme {
  readonly gradientClass: string;
  readonly accentClass: string;
  readonly categoryTag: string;
}

function resolvePosterTheme(course: CourseMasterRecord): PosterTheme {
  const cat = (course.category?.id ?? course.slug).toLowerCase();

  if (
    cat.includes('accounting') ||
    cat.includes('tally') ||
    cat.includes('adfa') ||
    cat.includes('cae')
  ) {
    return {
      gradientClass: 'from-[#0B1F3A] via-[#133A6B] to-[#0F2C52]',
      accentClass: 'bg-[#F6A45B]',
      categoryTag: course.category?.label ?? 'Accounting & Taxation',
    };
  }

  if (
    cat.includes('career') ||
    cat.includes('personality') ||
    cat.includes('spoken') ||
    cat.includes('detox')
  ) {
    return {
      gradientClass: 'from-[#0B1F3A] via-[#1B3A5C] to-[#134E4A]',
      accentClass: 'bg-[#F6A45B]',
      categoryTag: course.category?.label ?? 'Career & Soft Skills',
    };
  }

  if (
    cat.includes('marketing') ||
    cat.includes('sales') ||
    cat.includes('hr') ||
    cat.includes('management')
  ) {
    return {
      gradientClass: 'from-[#0B1F3A] via-[#1E3A5F] to-[#1E293B]',
      accentClass: 'bg-[#F6A45B]',
      categoryTag: course.category?.label ?? 'Business & Management',
    };
  }

  return {
    gradientClass: 'from-[#0B1F3A] via-[#174A85] to-[#0F294A]',
    accentClass: 'bg-[#F6A45B]',
    categoryTag: course.category?.label ?? 'Computer & AI Training',
  };
}

export function CoursePosterBanner({
  course,
  variant = 'card',
  className = '',
}: CoursePosterBannerProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const safeBannerUrl = useMemo(() => {
    const check = validateCourseBannerImageUrl(course.bannerImageUrl);
    return check.valid ? check.normalizedUrl : null;
  }, [course.bannerImageUrl]);

  const theme = useMemo(() => resolvePosterTheme(course), [course]);
  const classroomAvailable =
    course.commercial.optionalClassroom?.available === true;
  const modeLabel = classroomAvailable
    ? 'ONLINE + OPTIONAL CLASSROOM'
    : 'ONLINE DIGITAL COURSE';
  const durationText =
    course.academic.durationLabel ??
    formatDuration(course.academic.durationMonths) ??
    'Self-Paced';
  const moduleCount =
    course.academic.modules.length || course.academic.moduleCount || null;
  const includesVideos = hasCourseRecordedVideos(
    course.learningPackage.recordedVideos
  );

  const isThumb = variant === 'thumbnail';
  const isFull = variant === 'full';

  if (safeBannerUrl && !imageFailed) {
    return (
      <div
        className={`relative overflow-hidden bg-[#0B1F3A] select-none ${
          isFull ? 'aspect-16/9 w-full' : 'aspect-16/9 w-full'
        } ${className}`}
      >
        <img
          src={safeBannerUrl}
          alt={`${course.name} — Official Course Poster`}
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/90 via-[#0B1F3A]/35 to-transparent" />
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0B1F3A]/85 border border-white/15 text-[10px] font-bold uppercase tracking-wider text-[#F6A45B]">
            <ShieldCheck className="w-3 h-3 shrink-0" />
            {modeLabel}
          </span>
          {!isThumb && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/95 text-[#0B1F3A] text-[10px] font-bold shadow-xs">
              <Clock className="w-3 h-3 text-[#174A85]" />
              {durationText}
            </span>
          )}
        </div>
        <div className="absolute bottom-3 left-3 right-3 text-white">
          <p
            className={`font-bold leading-snug line-clamp-2 ${
              isThumb ? 'text-xs' : isFull ? 'text-2xl' : 'text-base'
            }`}
          >
            {course.name}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${theme.gradientClass} text-white select-none flex flex-col justify-between aspect-16/9 w-full ${
        isThumb ? 'p-3' : isFull ? 'p-7 sm:p-9' : 'p-4 sm:p-5'
      } ${className}`}
    >
      {/* Subtle geometric institutional texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)',
          backgroundSize: isThumb ? '14px 14px' : '22px 22px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 w-40 h-40 rounded-full bg-[#F6A45B]/15 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -bottom-10 w-36 h-36 rounded-full bg-sky-400/10 blur-2xl"
      />

      {/* Top Brand Header */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/images/empower-educare-logo.png"
            alt="Empower Educare"
            className={`rounded-md bg-white/95 p-0.5 object-contain shrink-0 ${
              isThumb ? 'w-5 h-5' : isFull ? 'w-9 h-9' : 'w-6 h-6'
            }`}
          />
          <div className="min-w-0">
            <p
              className={`font-bold uppercase tracking-wider text-white/95 truncate ${
                isThumb ? 'text-[8px]' : isFull ? 'text-xs' : 'text-[10px]'
              }`}
            >
              Empower Educare
            </p>
            {!isThumb && (
              <p
                className={`text-slate-300 truncate ${
                  isFull ? 'text-[11px]' : 'text-[9px]'
                }`}
              >
                Est. 2003 · Varanasi
              </p>
            )}
          </div>
        </div>

        <span
          className={`shrink-0 rounded-md bg-white/10 border border-white/20 font-semibold text-[#F6A45B] ${
            isThumb
              ? 'px-1.5 py-0.5 text-[8px]'
              : isFull
                ? 'px-3 py-1 text-xs'
                : 'px-2 py-0.5 text-[10px]'
          }`}
        >
          {durationText}
        </span>
      </div>

      {/* Center Title Block */}
      <div className="relative z-10 my-auto py-1 space-y-1">
        {!isThumb && (
          <div className="flex items-center gap-2">
            <span
              className={`h-0.5 rounded-full ${theme.accentClass} ${
                isFull ? 'w-8' : 'w-5'
              }`}
              aria-hidden="true"
            />
            <span
              className={`font-semibold uppercase tracking-wider text-[#F6A45B] truncate ${
                isFull ? 'text-xs' : 'text-[10px]'
              }`}
            >
              {theme.categoryTag}
            </span>
          </div>
        )}
        <h3
          className={`font-extrabold tracking-tight text-white leading-tight line-clamp-2 ${
            isThumb
              ? 'text-xs'
              : isFull
                ? 'text-2xl sm:text-3xl'
                : 'text-base sm:text-lg'
          }`}
        >
          {course.name}
        </h3>
        {!isThumb && (course.fullForm || course.tagline) && (
          <p
            className={`text-slate-200/90 line-clamp-1 ${
              isFull ? 'text-sm sm:text-base' : 'text-[11px]'
            }`}
          >
            {course.fullForm ?? course.tagline}
          </p>
        )}
      </div>

      {/* Bottom Institutional Bar */}
      <div
        className={`relative z-10 flex items-center justify-between gap-2 border-t border-white/15 ${
          isThumb ? 'pt-1.5 text-[8px]' : isFull ? 'pt-3 text-xs' : 'pt-2 text-[10px]'
        }`}
      >
        <span className="font-bold uppercase tracking-wider text-[#F6A45B] truncate">
          {modeLabel}
        </span>
        {!isThumb && (
          <div className="flex items-center gap-2.5 text-slate-200 shrink-0 font-medium">
            {moduleCount !== null && (
              <span className="inline-flex items-center gap-1">
                <Layers className="w-3 h-3 text-[#F6A45B]" />
                {moduleCount} Modules
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <BookOpen className="w-3 h-3 text-sky-300" />
              {includesVideos ? 'Videos + E-Books' : 'E-Books & PPTs'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

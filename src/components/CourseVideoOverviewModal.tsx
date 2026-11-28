import { ExternalLink, PlayCircle, X } from 'lucide-react';
import { useEffect } from 'react';
import { parseYouTubePreviewUrl } from '../utils/youtubeEmbed';

interface CourseVideoOverviewModalProps {
  readonly courseName: string;
  readonly courseSlug: string;
  readonly youtubePreviewUrl: string;
  readonly onClose: () => void;
  readonly onViewDetails?: (slug: string) => void;
}

export function CourseVideoOverviewModal({
  courseName,
  courseSlug,
  youtubePreviewUrl,
  onClose,
  onViewDetails,
}: CourseVideoOverviewModalProps) {
  const parsed = parseYouTubePreviewUrl(youtubePreviewUrl);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!parsed.valid || !parsed.embedUrl) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/80 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="course-video-overview-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden ee-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 bg-[#0B1F3A] text-white border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <PlayCircle className="w-5 h-5 text-[#F6A45B] shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F6A45B]">
                Course Overview Video
              </p>
              <h2
                id="course-video-overview-title"
                className="text-sm sm:text-base font-bold text-white truncate"
              >
                {courseName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video overview modal"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-black aspect-video w-full">
          <iframe
            src={parsed.embedUrl}
            title={`${courseName} — Course Overview Video`}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] text-xs">
          <p className="text-[#64748B]">
            Privacy-enhanced YouTube player (<span className="font-mono">youtube-nocookie.com</span>)
          </p>
          <div className="flex items-center gap-2.5">
            {parsed.watchUrl && (
              <a
                href={parsed.watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-[#174A85] hover:bg-[#F0F7FF] transition-colors"
              >
                <span>Open on YouTube</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {onViewDetails && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewDetails(courseSlug);
                }}
                className="px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ee-btn-blue"
              >
                Full Course Details
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

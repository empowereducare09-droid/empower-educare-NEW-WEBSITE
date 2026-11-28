import { BookOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import careerCoverArt from '../../assets/images/ebook_cover_career_management_1795689180402.jpg';
import computerCoverArt from '../../assets/images/ebook_cover_computer_digital_1795689178001.jpg';
import excelCoverArt from '../../assets/images/ebook_cover_excel_office_1795689180098.jpg';
import tallyCoverArt from '../../assets/images/ebook_cover_tally_taxation_1795689177389.jpg';
import type { EbookCoverTheme } from '../../data/ebooksCatalog';

const COVER_THEME_ART: Record<EbookCoverTheme, string> = {
  tally_taxation: tallyCoverArt,
  excel_office: excelCoverArt,
  computer_digital: computerCoverArt,
  career_management: careerCoverArt,
};

const COVER_THEME_FALLBACK_BG: Record<EbookCoverTheme, string> = {
  tally_taxation: 'from-[#0B1F3A] via-[#13325B] to-[#0B1F3A]',
  excel_office: 'from-[#0F2C38] via-[#164E53] to-[#0B1F3A]',
  computer_digital: 'from-[#0E1B3A] via-[#1E3A6E] to-[#0B1F3A]',
  career_management: 'from-[#2A1529] via-[#1A2444] to-[#0B1F3A]',
};

export interface BookCoverArtworkProps {
  readonly title: string;
  readonly number: string;
  readonly category: string;
  readonly author: string;
  readonly edition: string;
  readonly coverTheme: EbookCoverTheme;
  readonly coverImageUrl: string | null;
  readonly compact?: boolean;
}

/**
 * Editorial 3:4 Book Cover renderer with Google Drive / custom cover image
 * support, bundled generated artwork, and zero-broken-image CSS fallback.
 */
export function BookCoverArtwork({
  title,
  number,
  category,
  author,
  edition,
  coverTheme,
  coverImageUrl,
  compact = false,
}: BookCoverArtworkProps) {
  const [customFailed, setCustomFailed] = useState(false);
  const [themeFailed, setThemeFailed] = useState(false);

  useEffect(() => {
    setCustomFailed(false);
  }, [coverImageUrl]);

  const useCustomImage = Boolean(coverImageUrl && !customFailed);
  const activeSrc = useCustomImage
    ? coverImageUrl!
    : !themeFailed
      ? COVER_THEME_ART[coverTheme]
      : null;

  return (
    <div
      className={`relative w-full aspect-[3/4] overflow-hidden rounded-lg bg-gradient-to-br ${COVER_THEME_FALLBACK_BG[coverTheme]} text-white select-none shadow-sm`}
    >
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={`${title} by ${author} — book cover`}
          referrerPolicy="no-referrer"
          onError={() => {
            if (useCustomImage) {
              setCustomFailed(true);
            } else {
              setThemeFailed(true);
            }
          }}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center opacity-20">
          <BookOpen className="h-16 w-16 text-[#F6A45B]" aria-hidden="true" />
        </div>
      )}

      {/* Subtle vertical book spine crease */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/45 via-white/10 to-transparent"
      />

      {/* Measured contrast scrim so typography remains ≥ 4.5:1 over every cover */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          useCustomImage
            ? 'bg-gradient-to-t from-[#071426]/90 via-[#071426]/20 to-[#071426]/45'
            : 'bg-gradient-to-t from-[#071426]/92 via-[#071426]/45 to-[#071426]/55'
        }`}
      />

      {/* Editorial Publisher Cover Typography */}
      <div
        className={`relative z-10 flex h-full flex-col justify-between ${
          compact ? 'p-2.5' : 'p-4'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-wider text-[#F6A45B]">
          <span className="truncate uppercase">
            {compact ? 'Empower' : 'Empower Educare'}
          </span>
          <span className="font-mono tabular-nums text-white/85 shrink-0">
            #{number}
          </span>
        </div>

        <div className={compact ? 'space-y-1' : 'space-y-2'}>
          {!compact && (
            <div className="h-0.5 w-8 bg-[#F6A45B]" aria-hidden="true" />
          )}
          <p
            className={`font-bold leading-snug text-white drop-shadow-xs ${
              compact ? 'text-[11px] line-clamp-2' : 'text-base sm:text-[17px] line-clamp-3'
            }`}
          >
            {title}
          </p>
          {!compact && (
            <p className="text-[11px] text-slate-200/90 truncate">
              {category}
            </p>
          )}
          <div
            className={`flex items-center justify-between gap-1 border-t border-white/20 ${
              compact ? 'pt-1 text-[9px]' : 'pt-2 text-[11px]'
            } text-slate-200`}
          >
            <span className="font-semibold text-white truncate">{author}</span>
            {!compact && (
              <span className="font-mono text-[10px] text-[#F6A45B] truncate shrink-0">
                {edition.replace(' Edition', '')}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

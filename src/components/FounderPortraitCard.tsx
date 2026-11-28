import { Award, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { SocialLinksBar } from './SocialLinksBar';

interface FounderPortraitCardProps {
  readonly variant?: 'home' | 'founder';
}

const FOUNDER_PORTRAIT_SRC =
  '/assets/aistudio/Polished_Corporate_Headshot_Portrait_36985690.png';

export function FounderPortraitCard({
  variant = 'founder',
}: FounderPortraitCardProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <figure
      data-surface="dark"
      className="relative overflow-hidden rounded-2xl border border-[#174A85]/45 bg-[#0B1F3A] text-white shadow-xl"
    >
      {/* Top Institutional Bar */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-3 bg-[#0B1F3A] border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/images/empower-educare-logo.png"
            alt="Empower Educare official emblem"
            className="w-8 h-8 rounded-full bg-white p-0.5 object-contain shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-wide text-white truncate">
              Empower Educare
            </p>
            <p className="text-[10px] font-medium text-[#F6A45B] truncate">
              IFAP Institute (2003) → Empower Educare
            </p>
          </div>
        </div>
        <span className="font-mono text-[11px] font-semibold text-slate-200 shrink-0">
          EST. 2003 · VARANASI
        </span>
      </div>

      {/* Portrait Frame */}
      <div className="relative aspect-[4/4.35] w-full bg-gradient-to-b from-[#E2E8F0] via-[#CBD5E1] to-[#0B1F3A] overflow-hidden">
        {!imageError ? (
          <img
            src={FOUNDER_PORTRAIT_SRC}
            alt="Ashish Verma — Founder and Director of Empower Educare"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <div
            className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B1F3A] via-[#102A43] to-[#174A85] p-8 text-center"
            role="img"
            aria-label="Ashish Verma — Founder and Director, Empower Educare"
          >
            <div className="w-24 h-24 rounded-full border-2 border-[#F6A45B] bg-[#0B1F3A]/80 flex items-center justify-center shadow-lg">
              <span
                className="text-3xl font-bold tracking-tight text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                AV
              </span>
            </div>
            <p className="mt-4 text-xs font-semibold text-[#F6A45B]">
              Official Leadership Profile
            </p>
          </div>
        )}

        {/* Subtle bottom scrim for seamless transition into caption panel */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0B1F3A] via-[#0B1F3A]/60 to-transparent"
          aria-hidden="true"
        />
      </div>

      {/* Executive Caption Panel */}
      <figcaption className="relative z-10 bg-[#0B1F3A] px-5 pb-5 pt-2 space-y-2.5">
        <div className="w-10 h-1 bg-[#F97316] rounded-full" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F6A45B]">
            Founder &amp; Director · Empower Educare
          </p>
          <p
            className="text-2xl font-bold tracking-tight text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Ashish Verma
          </p>
          <p className="text-xs text-slate-200 leading-relaxed">
            PGDCA · M.Sc. IT · Tally Certified Professional (ICB, London)
          </p>
        </div>

        <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200">
          <span className="inline-flex items-center gap-1.5 font-medium text-white">
            <Award className="w-3.5 h-3.5 text-[#F6A45B] shrink-0" />
            <span>Career Visioning Expertise (Since 2003)</span>
          </span>
          {variant === 'founder' && (
            <span className="inline-flex items-center gap-1 text-slate-300">
              <ShieldCheck className="w-3.5 h-3.5 text-[#F6A45B] shrink-0" />
              <span>Nichibagh, Varanasi</span>
            </span>
          )}
        </div>

        <div className="pt-3 border-t border-white/10 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            Official Channels &amp; Reviews
          </p>
          <SocialLinksBar
            theme="dark"
            size="sm"
            ariaLabel="Connect with Empower Educare and Founder Ashish Verma"
          />
        </div>
      </figcaption>
    </figure>
  );
}

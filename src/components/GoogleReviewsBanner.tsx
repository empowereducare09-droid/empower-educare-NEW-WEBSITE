import {
  Award,
  CheckCircle2,
  ExternalLink,
  Globe,
  MapPin,
  MessageCircle,
  Star,
} from 'lucide-react';
import {
  BRAND_CONTACT,
  BRAND_LINKS,
  BRAND_METRICS,
  OFFICIAL_WEB_PORTALS,
} from '../data/brandConfig';
import { getOfficialWhatsAppQuickConnectUrl } from '../config/campusContact';
import { SocialLinksBar } from './SocialLinksBar';

interface GoogleReviewsBannerProps {
  readonly variant?: 'home' | 'about';
  readonly showSocialBar?: boolean;
}

export function GoogleReviewsBanner({
  variant = 'home',
  showSocialBar = false,
}: GoogleReviewsBannerProps) {
  return (
    <section
      aria-label="Verified Google Reviews and Institutional Trust"
      className={
        variant === 'home'
          ? 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16'
          : ''
      }
    >
      <div className="rounded-2xl border border-[#CBD5E1] bg-gradient-to-br from-white via-[#F8FAFC] to-[#FFF7ED] p-6 sm:p-8 lg:p-10 shadow-sm space-y-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Verified 4.7 Star Rating Highlight */}
          <div className="lg:col-span-4 rounded-xl bg-[#0B1F3A] text-white p-6 space-y-4 border border-[#174A85] shadow-md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F6A45B]">
                Google Verified Listing
              </span>
              <span className="font-mono text-[11px] text-slate-300">
                EST. {BRAND_CONTACT.establishedYear}
              </span>
            </div>

            <div className="flex items-end gap-3">
              <span
                className="text-5xl font-extrabold font-mono tabular-nums tracking-tight text-white leading-none"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {BRAND_METRICS.googleRating.toFixed(1)}
              </span>
              <div className="pb-1 space-y-1">
                <div
                  className="flex items-center gap-0.5 text-[#FBBF24]"
                  aria-label="4.7 out of 5 stars on Google"
                >
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <Star
                      key={idx}
                      className={`w-4 h-4 ${
                        idx < 4
                          ? 'fill-[#FBBF24] text-[#FBBF24]'
                          : 'fill-[#FBBF24]/70 text-[#FBBF24]'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs font-medium text-slate-200">
                  Rated {BRAND_METRICS.googleRatingDisplay} on Google
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-white/15 space-y-1.5 text-xs text-slate-200">
              <p className="font-semibold text-white">
                {BRAND_METRICS.googleBusinessLabel}
              </p>
              <p className="flex items-center gap-1.5 text-slate-300">
                <MapPin className="w-3.5 h-3.5 text-[#F6A45B] shrink-0" />
                <span>{BRAND_CONTACT.campusArea}</span>
              </p>
            </div>
          </div>

          {/* Right: Institutional Trust Details & Official Google Reviews CTA */}
          <div className="lg:col-span-8 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#174A85] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>
                  Verified Student Trust · {BRAND_METRICS.establishedLabel}
                </span>
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A] leading-snug">
                4.7★ Rated on Google — Empower Educare India Pvt. Ltd. / IFAP Institute, Varanasi
              </h2>
              <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
                Trusted by learners, working professionals, and training partners since{' '}
                <strong>2003</strong> in <strong>Nichibagh, Varanasi</strong>. Read authentic,
                unfiltered student feedback directly on our official Google Reviews profile—we
                never display fabricated or synthetic reviews.
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm text-[#102A43]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                <span>Practical accounting, TallyPrime, Excel &amp; IT training since 2003</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                <span>Transparent separation of online fees and optional campus lab training</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                <span>Direct verification on Google Reviews — zero fabricated testimonials</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                <span>Dedicated WhatsApp guidance desk for students, parents &amp; partners</span>
              </li>
            </ul>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={BRAND_LINKS.googleReviews}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-orange shadow-xs whitespace-nowrap"
              >
                <Star className="w-4 h-4 fill-current shrink-0" />
                <span>Read Verified Reviews on Google</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>

              <a
                href={getOfficialWhatsAppQuickConnectUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg border border-[#15803D]/35 bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>WhatsApp Desk: {BRAND_CONTACT.primaryWhatsApp.display}</span>
              </a>
            </div>
          </div>
        </div>

        {showSocialBar && (
          <div className="pt-5 border-t border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                Connect on Official Channels
              </p>
              <SocialLinksBar theme="light" size="sm" showLabels />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#174A85]">
                Official Brand Web Portals
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {OFFICIAL_WEB_PORTALS.map((portal) => (
                  <a
                    key={portal.id}
                    href={portal.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] transition-colors"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#174A85] shrink-0" />
                    <span>{portal.displayUrl}</span>
                    <ExternalLink className="w-3 h-3 text-[#64748B] shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

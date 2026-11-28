import { ExternalLink, Globe, MessageCircle, Star } from 'lucide-react';
import {
  CAMPUS_CONTACT,
  getOfficialWhatsAppQuickConnectUrl,
  getSecondaryWhatsAppSupportUrl,
} from '../config/campusContact';
import {
  BRAND_CONTACT,
  BRAND_LINKS,
  BRAND_METRICS,
  OFFICIAL_WEB_PORTALS,
} from '../data/brandConfig';
import { SocialLinksBar } from './SocialLinksBar';

interface FooterProps {
  navigate: (path: string) => void;
}

export function Footer({ navigate }: FooterProps) {
  const linkClass =
    'text-sm text-[#E5E7EB] hover:text-white hover:underline decoration-[#F6A45B] underline-offset-4 transition-colors duration-150 text-left cursor-pointer';

  return (
    <footer
      data-surface="dark"
      className="bg-[#174A85] text-[#E5E7EB] border-t-2 border-[#F6A45B] no-print"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-10">
          {/* Institutional Identity & Direct WhatsApp / Social Channels */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-3 text-white">
              <img
                src="/images/empower-educare-logo.png"
                alt="Empower Educare official logo"
                className="w-12 h-12 rounded-full bg-white/95 p-0.5 object-contain shrink-0 shadow-xs"
              />
              <div>
                <span
                  className="block text-lg font-bold tracking-tight leading-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Empower Educare
                </span>
                <span className="block text-xs font-medium text-[#F6A45B]">
                  Empower Educare India Pvt. Ltd. — Since 2003
                </span>
              </div>
            </div>
            <p className="text-sm text-[#E5E7EB] leading-relaxed max-w-sm">
              Education · Technology · Skill Development. Established in 2003 in Nichibagh,
              Varanasi (formerly IFAP Institute). Job-ready accounting, TallyPrime, Excel,
              computer education, and AI-powered career training.
            </p>
            <div className="text-xs text-[#E5E7EB] space-y-1.5 pt-1">
              <p>Main Campus: {BRAND_CONTACT.campusArea}</p>
              <p>Founder &amp; Director: Ashish Verma · Educator &amp; Author</p>
              <p className="inline-flex items-center gap-1.5 font-semibold text-[#FBBF24]">
                <Star className="w-3.5 h-3.5 fill-[#FBBF24] text-[#FBBF24] shrink-0" />
                <span>{BRAND_METRICS.googleRatingDisplay} Rated on Google Reviews</span>
              </p>

              {/* Primary & Secondary WhatsApp Support Buttons */}
              <div className="pt-2 flex flex-col items-start gap-2">
                <a
                  href={getOfficialWhatsAppQuickConnectUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#F6A45B]/50 bg-[#0B1F3A]/75 px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B1F3A] transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="h-4 w-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
                  <span>Primary WhatsApp: {CAMPUS_CONTACT.whatsappDisplay}</span>
                </a>
                <a
                  href={getSecondaryWhatsAppSupportUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-[#E5E7EB] hover:bg-white/20 hover:text-white transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-[#86EFAC] shrink-0" aria-hidden="true" />
                  <span>Secondary Support: {BRAND_CONTACT.secondaryWhatsApp.display}</span>
                </a>
              </div>
            </div>

            {/* Official Social Media & Platform Icon Buttons */}
            <div className="pt-2 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F6A45B]">
                Official Social &amp; Platform Channels
              </p>
              <SocialLinksBar theme="dark" size="sm" />
            </div>
          </div>

          {/* Courses & Learning */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Courses &amp; Learning</h3>
            <ul className="space-y-2">
              <li>
                <button type="button" onClick={() => navigate('/courses')} className={linkClass}>
                  All AI-Powered Courses
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/courses/ai-powered-adfa')}
                  className={linkClass}
                >
                  AI-Powered ADFA
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/courses/tallyprime-ultimate')}
                  className={linkClass}
                >
                  TallyPrime Ultimate
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/courses/excel-expert')}
                  className={linkClass}
                >
                  Excel Expert &amp; MIS
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/#android-app')} className={linkClass}>
                  Android Learning App
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/free-tests')} className={linkClass}>
                  Free Tests &amp; Resources
                </button>
              </li>
            </ul>
          </div>

          {/* Admissions & Student Services */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Student Services</h3>
            <ul className="space-y-2">
              <li>
                <button type="button" onClick={() => navigate('/admissions')} className={linkClass}>
                  Online Admission Form
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/student')} className={linkClass}>
                  Student Learning Portal
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/verify')} className={linkClass}>
                  Verify Student &amp; Certificate
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/pay-now')} className={linkClass}>
                  Pay Fees &amp; Receipts
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/updates')} className={linkClass}>
                  Notices &amp; Offers
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/jobs')} className={linkClass}>
                  Jobs &amp; Placements
                </button>
              </li>
            </ul>
          </div>

          {/* Institute & Partners */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Institute</h3>
            <ul className="space-y-2">
              <li>
                <button type="button" onClick={() => navigate('/about')} className={linkClass}>
                  About &amp; Journey (2003)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/founder')} className={linkClass}>
                  Founder — Ashish Verma
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/partners')} className={linkClass}>
                  Franchise &amp; Partners
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/contact')} className={linkClass}>
                  Contact Campus
                </button>
              </li>
              <li>
                <a
                  href={BRAND_LINKS.googleReviews}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${linkClass} inline-flex items-center gap-1`}
                >
                  <span>4.7★ Google Reviews</span>
                  <ExternalLink className="w-3 h-3 text-[#F6A45B] shrink-0" />
                </a>
              </li>
            </ul>
          </div>

          {/* Official Brand Portals & Ecosystem */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Official Brand Portals</h3>
            <ul className="space-y-2">
              {OFFICIAL_WEB_PORTALS.map((portal) => (
                <li key={portal.id}>
                  <a
                    href={portal.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkClass} inline-flex items-center gap-1.5`}
                  >
                    <Globe className="w-3.5 h-3.5 text-[#F6A45B] shrink-0" />
                    <span>{portal.displayUrl}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={BRAND_LINKS.androidApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${linkClass} inline-flex items-center gap-1.5`}
                >
                  <span>Android App (Google Play)</span>
                  <ExternalLink className="w-3 h-3 text-[#F6A45B] shrink-0" />
                </a>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/ecosystem')} className={linkClass}>
                  Unified Digital Ecosystem
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/policies')} className={linkClass}>
                  Legal &amp; Policies
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Deep Navy Legal & Staging Sub-bar */}
      <div className="bg-[#102A43] border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#E5E7EB]">
          <div className="space-y-0.5">
            <p>
              © {new Date().getFullYear()} Empower Educare India Pvt. Ltd. (Est. 2003, Nichibagh,
              Varanasi). One Brand, One Connected Ecosystem.
            </p>
            <p className="font-mono text-[#F6A45B]">
              empowereducare.com/course · www.empowereducare.in
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('/policies#privacy')}
              className="hover:text-[#F6A45B] transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => navigate('/policies#terms')}
              className="hover:text-[#F6A45B] transition-colors cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => navigate('/policies#refund')}
              className="hover:text-[#F6A45B] transition-colors cursor-pointer"
            >
              Refund Policy
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

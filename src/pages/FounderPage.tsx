import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  GraduationCap,
  Landmark,
  MapPin,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isAdminDevPreviewEnabled } from '../admin/devPreview';
import { devPreviewStore } from '../admin/services/devPreviewData';
import { FounderPortraitCard } from '../components/FounderPortraitCard';
import {
  DEFAULT_FOUNDER_AUTHORED_BOOKS,
  DEFAULT_FOUNDER_PROFILE,
  type AuthoredBookEntry,
  type FounderBookCategory,
  type FounderProfileData,
} from '../data/founderProfile';

export type { AuthoredBookEntry, FounderBookCategory };
export const FOUNDER_AUTHORED_BOOKS: readonly AuthoredBookEntry[] =
  DEFAULT_FOUNDER_AUTHORED_BOOKS;

const BOOK_FILTER_TABS: readonly FounderBookCategory[] = [
  'All',
  'TallyPrime & Taxation',
  'Office & Computer',
  'Career, English & Management',
];

export interface FounderPageProps {
  readonly navigate: (path: string) => void;
  readonly embedded?: boolean;
}

export function FounderPage({ navigate, embedded = false }: FounderPageProps) {
  const [profile, setProfile] = useState<FounderProfileData>(() =>
    isAdminDevPreviewEnabled()
      ? devPreviewStore.getFounderProfile()
      : DEFAULT_FOUNDER_PROFILE
  );
  const [selectedBookCategory, setSelectedBookCategory] =
    useState<FounderBookCategory>('All');

  useEffect(() => {
    const syncFromPreview = () => {
      if (isAdminDevPreviewEnabled()) {
        setProfile(devPreviewStore.getFounderProfile());
      }
    };

    syncFromPreview();
    window.addEventListener('empower:storefront-updated', syncFromPreview);

    const controller = new AbortController();
    if (!isAdminDevPreviewEnabled()) {
      void fetch('/api/v1/public/cms/founder-profile', {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { profile?: FounderProfileData };
          if (data.profile) setProfile(data.profile);
        })
        .catch(() => {
          // Keep verified default profile fallback when offline
        });
    }

    return () => {
      window.removeEventListener('empower:storefront-updated', syncFromPreview);
      controller.abort();
    };
  }, []);

  const filteredBooks = useMemo(() => {
    if (selectedBookCategory === 'All') return profile.featuredBooks;
    return profile.featuredBooks.filter(
      (b) => b.category === selectedBookCategory
    );
  }, [profile.featuredBooks, selectedBookCategory]);

  const profileBody = (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 space-y-14">
      {/* Top Grid: Portrait, Varanasi Roots & Qualifications + Executive Biography */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-4 space-y-5">
          <FounderPortraitCard variant="founder" />

          {/* Verified Academic Qualifications Card */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#174A85]">
              <GraduationCap
                className="w-4 h-4 text-[#F97316] shrink-0"
                aria-hidden="true"
              />
              <span>Academic &amp; Professional Qualifications</span>
            </div>
            <div className="divide-y divide-[#E5E7EB]">
              {profile.qualifications.map((item, idx) => (
                <div
                  key={`${item.credential}-${idx}`}
                  className="py-2.5 first:pt-0 last:pb-0"
                >
                  <p className="text-sm font-bold text-[#0B1F3A]">
                    {item.credential}
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Varanasi Roots & Leadership Highlights */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-2.5 text-sm">
            <div className="flex items-center gap-2 font-bold text-[#174A85]">
              <MapPin
                className="w-4 h-4 text-[#F97316] shrink-0"
                aria-hidden="true"
              />
              <span>Varanasi Roots &amp; Leadership</span>
            </div>
            {profile.varanasiHighlights.map((highlight, idx) => (
              <p key={idx} className="text-[#475569]">
                · {highlight}
              </p>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-8">
          {/* Official Biography */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-7 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#174A85]">
              <Landmark
                className="w-4 h-4 text-[#F97316] shrink-0"
                aria-hidden="true"
              />
              <span>
                Official Leadership Profile · Varanasi Roots · Nichibagh Campus ·
                Since 2003
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">
              {profile.bioHeading}
            </h2>
            {profile.bioParagraphs.map((paragraph, idx) => (
              <p
                key={idx}
                className="text-sm sm:text-base text-[#475569] leading-relaxed"
              >
                {paragraph}
              </p>
            ))}
          </div>

          {/* Career & Teaching Milestones */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-7 space-y-5">
            <div className="flex items-center gap-2">
              <Briefcase
                className="w-5 h-5 text-[#174A85] shrink-0"
                aria-hidden="true"
              />
              <h2 className="text-lg sm:text-xl font-bold text-[#174A85]">
                Institutional Leadership, Aptech Learning &amp; Guest Faculty
                Roles
              </h2>
            </div>
            <div className="divide-y divide-[#E5E7EB]">
              {profile.milestones.map((milestone, idx) => (
                <div
                  key={`${milestone.organization}-${idx}`}
                  className="py-4 first:pt-1 last:pb-0 space-y-1.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-bold text-[#0B1F3A]">
                      {milestone.organization}
                    </h3>
                    <span className="font-mono text-xs font-semibold text-[#174A85] tabular-nums">
                      {milestone.period} · {milestone.location}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#EA580C]">
                    {milestone.role}
                  </p>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    {milestone.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Sister Ventures */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Building2
                className="w-5 h-5 text-[#174A85] shrink-0"
                aria-hidden="true"
              />
              <h2 className="text-lg sm:text-xl font-bold text-[#174A85]">
                Sister Ventures &amp; Entrepreneurial Ecosystem
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {profile.ventures.map((venture, idx) => (
                <article
                  key={`${venture.name}-${idx}`}
                  className="bg-white border border-[#E5E7EB] border-t-2 border-t-[#174A85] rounded-xl p-6 space-y-2.5 ee-card-interactive"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-[#0B1F3A]">
                      {venture.name}
                    </h3>
                    <span className="font-mono text-xs font-semibold text-[#EA580C] tabular-nums">
                      {venture.established}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#174A85]">
                    {venture.tagline}
                  </p>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    {venture.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Complete Authored Books Section */}
      <section
        aria-labelledby="authored-books-heading"
        className="bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E7EB] pb-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#174A85]">
              <BookOpen className="w-4 h-4 text-[#F97316]" aria-hidden="true" />
              <span>
                Empower Educare Publications · Official Bibliography
              </span>
            </div>
            <h2
              id="authored-books-heading"
              className="text-2xl font-bold text-[#0B1F3A]"
            >
              Authored Books by Ashish Verma ({profile.featuredBooks.length}{' '}
              Titles)
            </h2>
            <p className="text-sm text-[#64748B] max-w-2xl">
              Structured study manuals, practical accounting workbooks, and
              career guides authored from real classroom mentoring in Varanasi
              since 2003.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/our-books')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ee-btn-orange shrink-0"
          >
            <span>Explore Our e-Books Store</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {BOOK_FILTER_TABS.map((category) => {
            const isActive = selectedBookCategory === category;
            const count =
              category === 'All'
                ? profile.featuredBooks.length
                : profile.featuredBooks.filter((b) => b.category === category)
                    .length;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedBookCategory(category)}
                aria-pressed={isActive}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0B1F3A] text-white'
                    : 'bg-[#F8FAFC] border border-[#CBD5E1] text-[#0B1F3A] hover:border-[#174A85]'
                }`}
              >
                {category} ({count})
              </button>
            );
          })}
        </div>

        {/* Authored Books Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredBooks.map((book, idx) => (
            <article
              key={`${book.title}-${idx}`}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white hover:border-[#174A85]/50 p-4 flex flex-col justify-between gap-3 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-bold text-[#174A85] tabular-nums">
                    #{book.number}
                  </span>
                  <span className="font-medium text-[#64748B] truncate">
                    {book.category}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#0B1F3A] leading-snug">
                  {book.title}
                </h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  {book.focus}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                <p className="text-[11px] font-semibold text-[#EA580C]">
                  Author: Ashish Verma
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/our-books')}
                  className="text-[11px] font-bold text-[#174A85] hover:underline cursor-pointer whitespace-nowrap"
                >
                  View e-Book →
                </button>
              </div>
            </article>
          ))}
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E7EB]">
          <div className="flex items-center gap-2 text-xs text-[#475569]">
            <Award
              className="w-4 h-4 text-[#174A85] shrink-0"
              aria-hidden="true"
            />
            <span>
              Enrolled Empower Educare students receive view-only digital access
              to mapped course study materials inside the Student LMS.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/courses')}
            className="text-xs font-bold text-[#174A85] hover:text-[#0B1F3A] hover:underline cursor-pointer whitespace-nowrap"
          >
            Explore All 20 Official Courses →
          </button>
        </div>
      </section>
    </div>
  );

  if (embedded) {
    return profileBody;
  }

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      <section className="bg-white border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg w-fit">
            <button
              type="button"
              onClick={() => navigate('/about')}
              aria-pressed={false}
              className="px-4 py-2 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap text-[#174A85] font-semibold hover:text-[#102A43] hover:bg-white"
            >
              Our Institute &amp; Journey (Since 2003)
            </button>
            <button
              type="button"
              onClick={() => navigate('/founder')}
              aria-pressed={true}
              className="px-4 py-2 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap bg-[#F6A45B] text-[#102A43] font-bold shadow-xs"
            >
              Founder &amp; Director — Ashish Verma
            </button>
          </div>

          <div className="space-y-3 max-w-4xl">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-[#174A85]">
              <span
                className="w-8 h-1 bg-[#F6A45B] rounded-full shrink-0"
                aria-hidden="true"
              />
              <span>{profile.eyebrow}</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-[#174A85] [text-wrap:balance]">
              {profile.headline}
            </h1>
            <p className="text-base text-[#64748B] leading-relaxed">
              {profile.subtitle}
            </p>
          </div>
        </div>
      </section>

      {profileBody}
    </div>
  );
}

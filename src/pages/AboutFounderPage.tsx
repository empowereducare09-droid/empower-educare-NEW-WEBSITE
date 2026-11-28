import {
  ArrowRight,
  Award,
  BookOpen,
  Building,
  CheckCircle2,
  GraduationCap,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { GoogleReviewsBanner } from '../components/GoogleReviewsBanner';
import { BRAND_CONTACT, BRAND_METRICS } from '../data/brandConfig';
import {
  fetchPublishedCmsPage,
  type PublicCmsPageDto,
} from '../services/cmsService';
import { FOUNDER_AUTHORED_BOOKS, FounderPage } from './FounderPage';

export { FOUNDER_AUTHORED_BOOKS };

interface AboutFounderPageProps {
  initialTab?: 'about' | 'founder';
  navigate: (path: string) => void;
}

const INSTITUTIONAL_PILLARS = [
  {
    index: '01.',
    title: 'Practical Business-Workflow Pedagogy',
    description:
      'Every accounting, TallyPrime, GST, Excel, and IT program is taught around real vouchers, return reconciliations, and workplace assignments developed in Varanasi classrooms since 2003.',
  },
  {
    index: '02.',
    title: 'Strict Online vs. Classroom Fee Separation',
    description:
      'Online course fees and optional Varanasi classroom/computer lab training fees are always displayed and billed separately—never bundled automatically without learner consent.',
  },
  {
    index: '03.',
    title: 'Lifetime Legacy & QR Record Continuity',
    description:
      'Student and certificate records issued under IFAP Institute and Empower Educare India Pvt. Ltd. remain permanently preserved and publicly verifiable through our zero-PII verification desk.',
  },
] as const;

const RECOGNITION_STANDARDS = [
  { label: 'ISO 9001:2015', detail: 'Quality Management Certified' },
  { label: 'IAF', detail: 'International Accreditation Forum' },
  { label: 'MCA', detail: 'Ministry of Corporate Affairs Registered' },
  { label: 'MSME', detail: 'Government of India Registered Enterprise' },
] as const;

export function AboutFounderPage({
  initialTab = 'about',
  navigate,
}: AboutFounderPageProps) {
  const isFounderView = initialTab === 'founder';
  const [cmsPage, setCmsPage] = useState<PublicCmsPageDto | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const slug = isFounderView ? 'founder' : 'about';
    setCmsPage(null);
    void fetchPublishedCmsPage(slug, { signal: controller.signal }).then(
      (page) => {
        if (page) setCmsPage(page);
      }
    );
    return () => controller.abort();
  }, [isFounderView]);

  const cms = cmsPage?.content;

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      {/* Sub-Header Switcher */}
      <section className="bg-white border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg w-fit">
            <button
              type="button"
              onClick={() => navigate('/about')}
              aria-pressed={!isFounderView}
              className={`px-4 py-2 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                !isFounderView
                  ? 'bg-[#F6A45B] text-[#102A43] font-bold shadow-xs'
                  : 'text-[#174A85] font-semibold hover:text-[#102A43] hover:bg-white'
              }`}
            >
              Our Institute &amp; Journey (Since 2003)
            </button>
            <button
              type="button"
              onClick={() => navigate('/founder')}
              aria-pressed={isFounderView}
              className={`px-4 py-2 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                isFounderView
                  ? 'bg-[#F6A45B] text-[#102A43] font-bold shadow-xs'
                  : 'text-[#174A85] font-semibold hover:text-[#102A43] hover:bg-white'
              }`}
            >
              Founder &amp; Director — Ashish Verma
            </button>
          </div>

          {isFounderView ? (
            <div className="space-y-3 max-w-4xl">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-[#174A85]">
                <span className="w-8 h-1 bg-[#F6A45B] rounded-full shrink-0" aria-hidden="true" />
                <span>
                  {cms?.heroEyebrow ||
                    'Varanasi · PGDCA · M.Sc. IT · Tally Certified Professional (ICB, London) · Since 2003'}
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-[#174A85] [text-wrap:balance]">
                {cms?.heroTitle ||
                  'Ashish Verma — Founder & Director, Empower Educare India Pvt. Ltd.'}
              </h1>
              <p className="text-base text-[#64748B] leading-relaxed">
                {cms?.heroSubtitle ||
                  'Educator, Author of 16 practical accounting, computer, and career books, and Founder & Director of Empower Educare India Pvt. Ltd. (formerly IFAP Institute, Since 2003, Nichibagh, Varanasi).'}
              </p>
            </div>
          ) : (
            <div className="space-y-5 max-w-4xl">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5 text-xs font-semibold text-[#174A85]">
                  <span className="w-8 h-1 bg-[#F6A45B] rounded-full shrink-0" aria-hidden="true" />
                  <span>
                    {cms?.heroEyebrow || 'Established 2003 · Nichibagh, Varanasi, Uttar Pradesh'}
                  </span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-bold text-[#174A85] [text-wrap:balance]">
                  {cms?.heroTitle ||
                    'From IFAP Institute (Since 2003) to Empower Educare’s Unified Digital Ecosystem'}
                </h1>
                <p className="text-base text-[#64748B] leading-relaxed max-w-3xl">
                  {cms?.heroSubtitle ||
                    'Built on practical discipline, real business accounting workflows, and structured classroom and online vocational education in Varanasi since 2003.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/courses')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange"
                >
                  Explore 20 Official Courses
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/admissions')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-blue"
                >
                  Online Admission Form
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/founder')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-outline"
                >
                  Meet Founder Ashish Verma
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {isFounderView ? (
        <FounderPage navigate={navigate} embedded />
      ) : (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 space-y-14">
          {/* Institutional Proof & Regulatory Credentials Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-1">
              <p className="text-xs font-semibold text-[#174A85]">Teaching Heritage</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A]">Since 2003</p>
              <p className="text-xs text-[#64748B]">IFAP Institute to Empower Educare, Varanasi</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-1">
              <p className="text-xs font-semibold text-[#174A85]">Students Mentored</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A]">10,000+</p>
              <p className="text-xs text-[#64748B]">Classroom &amp; online learners across India</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-1">
              <p className="text-xs font-semibold text-[#174A85]">Official Catalogue</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A]">20 Courses · 16 Books</p>
              <p className="text-xs text-[#64748B]">Practical accounting, TallyPrime, Excel &amp; AI</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-1">
              <p className="text-xs font-semibold text-[#174A85]">Verified Student Trust</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A]">
                {BRAND_METRICS.googleRatingDisplay} Google
              </p>
              <p className="text-xs text-[#64748B]">Recognized training institute in Varanasi</p>
            </div>
          </section>

          {/* Timeline */}
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#EA580C]">Institutional Milestones</p>
                <h2 className="text-2xl font-bold text-[#174A85]">Our Institutional Journey</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/our-books')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174A85] hover:text-[#EA580C] hover:underline cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Explore 16 Authored Books
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  year: 'Since 2003',
                  title: 'IFAP Institute Founded',
                  desc: 'Started in Nichibagh, Varanasi with a focus on practical accounting and computerized financial training.',
                },
                {
                  year: '16 Titles',
                  title: 'Authored Books & Study Manuals',
                  desc: 'Published 16 structured study books across TallyPrime, GST taxation, Excel, MS Office, CCC, Spoken English, and Career Yatra.',
                },
                {
                  year: 'Growth',
                  title: 'Evolution into Empower Educare',
                  desc: 'Expanded into Empower Educare India Pvt. Ltd. with 20 verified career courses, partner centers, and sister ventures.',
                },
                {
                  year: 'EDU-OS',
                  title: 'Unified Digital Ecosystem',
                  desc: 'Operating a connected public website, Master Admin Console, Student LMS, and QR Certificate Verification portal.',
                },
              ].map((m) => (
                <div
                  key={m.year}
                  className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-2.5 ee-card-interactive"
                >
                  <div className="w-8 h-1 bg-[#F6A45B] rounded-full" aria-hidden="true" />
                  <p className="font-mono text-sm font-bold text-[#174A85] tabular-nums">{m.year}</p>
                  <h3 className="text-base font-bold text-[#102A43]">{m.title}</h3>
                  <p className="text-sm text-[#64748B] leading-relaxed">{m.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Academic Philosophy & Governance Standards */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#EA580C]">Academic Standards</p>
                <h2 className="text-2xl font-bold text-[#174A85]">
                  How Empower Educare Prepares Job-Ready Learners
                </h2>
              </div>
              <div className="divide-y divide-[#E5E7EB]">
                {INSTITUTIONAL_PILLARS.map((pillar) => (
                  <div key={pillar.index} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <h3 className="text-base font-bold text-[#102A43]">
                      <span className="font-mono text-sm text-[#EA580C] mr-2">{pillar.index}</span>
                      {pillar.title}
                    </h3>
                    <p className="text-sm text-[#64748B] leading-relaxed">{pillar.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div
              data-surface="dark"
              className="lg:col-span-5 bg-gradient-to-br from-[#0B1F3A] via-[#102A43] to-[#174A85] text-white rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6 border-t-2 border-[#F97316]"
            >
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
                  <Award className="w-4 h-4 shrink-0" />
                  <span>Institutional Recognition &amp; Registrations</span>
                </div>
                <h2 className="text-xl font-bold text-white">
                  Registered &amp; Quality-Certified Education Enterprise
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  Empower Educare India Pvt. Ltd. operates with structured examination standards,
                  transparent fee receipts, and verifiable institutional credentials.
                </p>
              </div>

              <div className="divide-y divide-white/15 border-y border-white/15">
                {RECOGNITION_STANDARDS.map((item) => (
                  <div
                    key={item.label}
                    className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <span className="font-mono font-bold text-[#F6A45B]">{item.label}</span>
                    <span className="text-slate-200 text-right">{item.detail}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/verify')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg ee-btn-orange cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verify Certificate
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/policies')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg ee-btn-hero-ghost cursor-pointer whitespace-nowrap"
                >
                  Governance Policies
                </button>
              </div>
            </div>
          </section>

          {/* Verified 4.7★ Google Reviews, Social Channels & Official Brand Portals */}
          <GoogleReviewsBanner variant="about" showSocialBar />

          {/* Infrastructure & Classroom */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                  <Building className="w-4 h-4 shrink-0" />
                  Varanasi Campus &amp; Digital Learning Environment
                </div>
                <h2 className="text-2xl font-bold text-[#174A85]">
                  Practical Computer Labs, Structured Courses &amp; Legacy Record Continuity
                </h2>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  Empower Educare combines optional hands-on classroom and computer lab training in
                  Nichibagh, Varanasi with structured online delivery—while ensuring legacy IFAP and
                  Empower Educare student records remain protected and verifiable.
                </p>
                <ul className="space-y-2 text-sm text-[#102A43]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                    <span>Practical computer training aligned with accounting and office software</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                    <span>
                      Transparent separation between Online Course Fees and optional monthly Classroom
                      Fees
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                    <span>
                      Legacy certificate IDs preserved unchanged in the official verification portal
                    </span>
                  </li>
                </ul>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/courses')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange"
                >
                  Explore All Courses
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/contact')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ee-btn-outline"
                >
                  Contact Varanasi Campus
                </button>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div className="h-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-7 sm:p-8 flex flex-col items-center justify-center text-center space-y-4">
                <img
                  src="/images/empower-educare-logo.png"
                  alt="Empower Educare official logo"
                  className="w-20 h-20 object-contain shrink-0"
                />
                <div className="space-y-1.5 max-w-md">
                  <p className="text-base font-bold text-[#174A85]">
                    Empower Educare India Pvt. Ltd. — Since 2003
                  </p>
                  <p className="text-xs font-semibold text-[#EA580C] inline-flex items-center justify-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{BRAND_CONTACT.campusArea}</span>
                  </p>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    Visit our main campus in Nichibagh, Varanasi for hands-on computer lab sessions,
                    academic counseling, and verified classroom guidance.
                  </p>
                </div>
                <div className="w-full max-w-sm pt-3 border-t border-[#E5E7EB] flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[#0B1F3A]">
                  <a
                    href={BRAND_CONTACT.primaryWhatsApp.telHref}
                    className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#174A85] hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    {BRAND_CONTACT.primaryWhatsApp.display}
                  </a>
                  <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                  <button
                    type="button"
                    onClick={() => navigate('/ecosystem')}
                    className="inline-flex items-center gap-1 font-semibold text-[#174A85] hover:underline cursor-pointer"
                  >
                    <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                    Digital Ecosystem
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

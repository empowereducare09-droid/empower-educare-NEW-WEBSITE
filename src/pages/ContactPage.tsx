import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { SocialLinksBar } from '../components/SocialLinksBar';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  CAMPUS_CONTACT,
  getSecondaryWhatsAppSupportUrl,
} from '../config/campusContact';
import {
  BRAND_CONTACT,
  BRAND_LINKS,
  BRAND_METRICS,
  OFFICIAL_WEB_PORTALS,
} from '../data/brandConfig';
import {
  fetchPublishedCmsPage,
  type PublicCmsPageDto,
} from '../services/cmsService';
import {
  ALLOWED_CONTACT_SUBJECTS,
  submitContactEnquiry,
} from '../services/enquiryService';
import { ContactSubjectCategory, EnquirySubmissionResult } from '../types';

interface ContactPageProps {
  navigate: (path: string) => void;
}

const WHITE_LABEL_SUBJECT: ContactSubjectCategory =
  'White-Label Study Materials (B2B / Institutes)';

const POLICY_ALIGNED_FAQS = [
  {
    question: 'Are Online course fees and Varanasi classroom fees combined?',
    answer:
      'No. Online course fees and optional Varanasi classroom/computer lab fees are always presented separately. Classroom fees are never automatically added to online enrollment fees.',
  },
  {
    question: 'How do students access course study materials?',
    answer:
      'Enrolled students access course study materials through a separate authenticated read-only online learning environment tied to course entitlement—not through public download links on this website.',
  },
  {
    question: 'Who is eligible for White-Label Study Materials?',
    answer:
      'White-Label Study Materials is a restricted B2B / B2B2C commercial service exclusively for authorized Empower Educare partners and institutional customers under approved licensing terms. It is not a general public or ordinary student feature.',
  },
  {
    question: 'Will legacy IFAP Institute and Empower Educare certificates remain valid?',
    answer:
      'Yes. Existing IFAP Institute and Empower Educare student and certificate records and IDs since 2003 are preserved unchanged and can be checked anytime through our live online Certificate Verification portal.',
  },
];

export function ContactPage({ navigate }: ContactPageProps) {
  const initialContactQuery = useMemo(() => {
    if (typeof window === 'undefined' || !window.location?.search) {
      return {
        subject: 'Admissions & Course Fees' as ContactSubjectCategory,
        source: undefined as string | undefined,
        utmSource: undefined as string | undefined,
        utmMedium: undefined as string | undefined,
        utmCampaign: undefined as string | undefined,
      };
    }
    const params = new URLSearchParams(window.location.search);
    const subjectParam = (params.get('subject') ?? '').trim().toLowerCase();
    const sourceParam = params.get('source')?.trim() || undefined;
    const utmSource = params.get('utm_source')?.trim() || undefined;
    const utmMedium = params.get('utm_medium')?.trim() || undefined;
    const utmCampaign = params.get('utm_campaign')?.trim() || undefined;
    if (subjectParam === 'partner' || subjectParam === 'franchise' || sourceParam?.toLowerCase().includes('partner')) {
      return {
        subject: 'Franchise & Partner Inquiry' as ContactSubjectCategory,
        source: sourceParam ?? 'partner-portal',
        utmSource,
        utmMedium,
        utmCampaign,
      };
    }
    if (subjectParam === 'whitelabel' || subjectParam === 'white-label') {
      return {
        subject: WHITE_LABEL_SUBJECT,
        source: sourceParam ?? 'partner-portal',
        utmSource,
        utmMedium,
        utmCampaign,
      };
    }
    return {
      subject: 'Admissions & Course Fees' as ContactSubjectCategory,
      source: sourceParam,
      utmSource,
      utmMedium,
      utmCampaign,
    };
  }, []);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [subjectCategory, setSubjectCategory] = useState<ContactSubjectCategory>(
    initialContactQuery.subject
  );
  const [contactSource] = useState<string | undefined>(initialContactQuery.source);
  const [organizationName, setOrganizationName] = useState('');
  const [message, setMessage] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] =
    useState<EnquirySubmissionResult | null>(null);
  const [cmsPage, setCmsPage] = useState<PublicCmsPageDto | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchPublishedCmsPage('contact', { signal: controller.signal }).then(
      (page) => {
        if (page) setCmsPage(page);
      }
    );
    return () => controller.abort();
  }, []);

  const cms = cmsPage?.content;

  const formSectionRef = useRef<HTMLDivElement | null>(null);

  const isInstitutionalSubject =
    subjectCategory === WHITE_LABEL_SUBJECT ||
    subjectCategory === 'Franchise & Partner Inquiry';

  const whatsappDraft = useMemo(
    () =>
      buildWhatsAppMessage({
        enquiryKind: 'contact',
        subjectCategory,
        organizationName,
        studentName: fullName,
        note: message,
      }),
    [subjectCategory, organizationName, fullName, message]
  );

  const whatsappUrl = useMemo(
    () => buildWhatsAppUrl(CAMPUS_CONTACT.whatsappNumberE164, whatsappDraft),
    [whatsappDraft]
  );

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      delete next.form;
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);

    const result = await submitContactEnquiry({
      enquiryType: 'general_contact',
      fullName,
      mobile,
      email,
      subjectCategory,
      organizationName: isInstitutionalSubject ? organizationName : undefined,
      message,
      enquirySource: contactSource,
      utmSource: initialContactQuery.utmSource,
      utmMedium: initialContactQuery.utmMedium,
      utmCampaign: initialContactQuery.utmCampaign,
      consentAccepted,
      websiteHoneypot,
    });

    setIsSubmitting(false);

    if (!result.ok) {
      setErrors(result.errors ?? { form: result.notice });
      setSubmissionResult(null);
      return;
    }

    setErrors({});
    setSubmissionResult(result);
  };

  const handleReset = () => {
    setFullName('');
    setMobile('');
    setEmail('');
    setOrganizationName('');
    setMessage('');
    setConsentAccepted(false);
    setWebsiteHoneypot('');
    setErrors({});
    setSubmissionResult(null);
  };

  const selectWhiteLabelEnquiry = () => {
    setSubmissionResult(null);
    setSubjectCategory(WHITE_LABEL_SUBJECT);
    clearFieldError('subjectCategory');
    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const inputBaseClass =
    'w-full px-3.5 py-2.5 text-sm text-[#102A43] placeholder:text-[#64748B] bg-white border rounded-lg transition-colors';

  return (
    <div className="bg-[#F8FAFC] pb-20 ee-reveal">
      {/* Header Band */}
      <section className="bg-white border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          {cms?.bannerNotice && (
            <div className="rounded-lg border border-[#174A85]/20 bg-[#174A85]/5 px-4 py-2 text-xs font-medium text-[#102A43]">
              {cms.bannerNotice}
            </div>
          )}
          <div className="flex items-center gap-2.5 text-xs font-semibold text-[#174A85]">
            <span className="w-8 h-1 bg-[#F6A45B] rounded-full shrink-0" aria-hidden="true" />
            <span>
              {cms?.heroEyebrow ||
                'Campus Desk & Institutional Enquiries · Varanasi, Uttar Pradesh'}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#174A85]">
            {cms?.heroTitle || 'Contact Empower Educare'}
          </h1>
          <p className="text-base text-[#64748B] max-w-2xl leading-relaxed">
            {cms?.heroSubtitle ||
              'Reach out for general questions, Varanasi campus visit guidance, partner inquiries, or B2B White-Label Study Material licensing. For course-specific admissions, use our dedicated Admission Enquiry page.'}
          </p>
        </div>
      </section>

      {/* Contact Information Cards (Strictly Driven by Verified campusContact.ts) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Campus Location */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#F6A45B]/15 flex items-center justify-center">
                <MapPin className="w-4 h-4 text-[#174A85]" />
              </div>
              <h2 className="text-sm font-bold text-[#102A43]">Main Campus Location</h2>
              <p className="text-sm text-[#102A43] font-medium">
                {CAMPUS_CONTACT.cityRegionCountry}
              </p>
              {CAMPUS_CONTACT.streetAddress ? (
                <p className="text-xs text-[#64748B] leading-relaxed">
                  {CAMPUS_CONTACT.streetAddress}
                </p>
              ) : (
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Nichibagh Main Campus, Varanasi — call or WhatsApp for landmarks before visiting.
                </p>
              )}
            </div>
            {CAMPUS_CONTACT.googleMapsUrl && (
              <a
                href={CAMPUS_CONTACT.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174A85] hover:text-[#102A43] hover:underline"
              >
                Open Campus Map
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {/* Phone Desk */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#F6A45B]/15 flex items-center justify-center">
                <Phone className="w-4 h-4 text-[#174A85]" />
              </div>
              <h2 className="text-sm font-bold text-[#102A43]">Admission &amp; Support Helpline</h2>
              {CAMPUS_CONTACT.phoneDisplay && CAMPUS_CONTACT.phoneHref && (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-[#64748B]">Primary Helpline</p>
                  <a
                    href={CAMPUS_CONTACT.phoneHref}
                    className="block text-sm font-mono font-semibold text-[#174A85] hover:underline"
                  >
                    {CAMPUS_CONTACT.phoneDisplay}
                  </a>
                </div>
              )}
              {CAMPUS_CONTACT.secondaryPhoneDisplay && CAMPUS_CONTACT.secondaryPhoneHref && (
                <div className="pt-1 border-t border-[#F1F5F9] space-y-1">
                  <p className="text-[11px] font-medium text-[#64748B]">Secondary Support</p>
                  <a
                    href={CAMPUS_CONTACT.secondaryPhoneHref}
                    className="block text-sm font-mono font-semibold text-[#0B1F3A] hover:text-[#174A85] hover:underline"
                  >
                    {CAMPUS_CONTACT.secondaryPhoneDisplay}
                  </a>
                </div>
              )}
            </div>
            <p className="text-xs text-[#64748B]">
              {CAMPUS_CONTACT.workingHours ?? 'Call or WhatsApp during campus working hours.'}
            </p>
          </div>

          {/* WhatsApp Assistance */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#F6A45B]/15 flex items-center justify-center">
                <MessageCircle className="w-4 h-4 text-[#174A85]" />
              </div>
              <h2 className="text-sm font-bold text-[#102A43]">WhatsApp Assistance</h2>
              {whatsappUrl && CAMPUS_CONTACT.whatsappDisplay && (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Primary WhatsApp ({CAMPUS_CONTACT.whatsappDisplay})
                  </p>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] hover:text-[#166534] hover:underline"
                  >
                    Open Primary WhatsApp Chat
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
              <div className="pt-1 border-t border-[#F1F5F9] space-y-1">
                <p className="text-[11px] font-medium text-[#64748B]">
                  Secondary Support ({BRAND_CONTACT.secondaryWhatsApp.display})
                </p>
                <a
                  href={getSecondaryWhatsAppSupportUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174A85] hover:text-[#102A43] hover:underline"
                >
                  Open Secondary WhatsApp
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
            <p className="text-xs text-[#64748B]">
              Opening WhatsApp drafts a message; send inside the app to contact us.
            </p>
          </div>

          {/* Online Services & Campus Desk */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#F6A45B]/15 flex items-center justify-center">
                <Mail className="w-4 h-4 text-[#174A85]" />
              </div>
              <h2 className="text-sm font-bold text-[#102A43]">
                {CAMPUS_CONTACT.email ? 'Official Email & Desk' : 'Campus & Online Helpdesk'}
              </h2>
              {CAMPUS_CONTACT.email ? (
                <a
                  href={`mailto:${CAMPUS_CONTACT.email}`}
                  className="block text-sm font-medium text-[#174A85] hover:underline break-all"
                >
                  {CAMPUS_CONTACT.email}
                </a>
              ) : (
                <div className="space-y-1.5 text-xs">
                  <p className="text-[#64748B] leading-relaxed">
                    Submit queries via the Contact Form below or jump directly to our live desks:
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => navigate('/admissions')}
                      className="font-semibold text-[#174A85] hover:text-[#EA580C] hover:underline cursor-pointer"
                    >
                      Admissions
                    </button>
                    <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                    <button
                      type="button"
                      onClick={() => navigate('/verify')}
                      className="font-semibold text-[#174A85] hover:text-[#EA580C] hover:underline cursor-pointer"
                    >
                      Verify Certificate
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
              <Clock className="w-3.5 h-3.5 shrink-0 text-[#174A85]" />
              <span>
                {CAMPUS_CONTACT.workingHours ??
                  'Mon – Sat · Campus & WhatsApp Counseling Hours'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Content: General Contact Form + B2B White-Label & Policy FAQs */}
      <div
        ref={formSectionRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        {/* LEFT COLUMN: General Contact Enquiry Form */}
        <div className="lg:col-span-7">
          {submissionResult?.ok && submissionResult.summary ? (
            <section
              aria-live="polite"
              className="bg-white border border-[#F6A45B] rounded-xl p-6 sm:p-8 space-y-6 shadow-xs ee-reveal"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className={`w-6 h-6 shrink-0 mt-0.5 ${
                    submissionResult.mode === 'backend_accepted'
                      ? 'text-emerald-600'
                      : 'text-[#174A85]'
                  }`}
                />
                <div className="space-y-1">
                  <p
                    className={`text-xs font-semibold ${
                      submissionResult.mode === 'backend_accepted'
                        ? 'text-emerald-700'
                        : 'text-[#174A85]'
                    }`}
                  >
                    {submissionResult.mode === 'backend_accepted'
                      ? 'Enquiry Registered · Empower Educare Desk CRM'
                      : 'Validation Complete · Preview Fallback (Not Persisted)'}
                  </p>
                  <h2 className="text-2xl font-bold text-[#174A85]">
                    {submissionResult.mode === 'backend_accepted'
                      ? 'Contact Enquiry Received'
                      : 'Contact Message Preview Ready'}
                  </h2>
                </div>
              </div>

              <div
                className={`p-4 rounded-lg text-xs sm:text-sm text-[#102A43] leading-relaxed space-y-1.5 border ${
                  submissionResult.mode === 'backend_accepted'
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-[#FFF7ED] border-[#F6A45B]'
                }`}
              >
                <p>{submissionResult.notice}</p>
                {submissionResult.mode === 'backend_accepted' && submissionResult.enquiryRef ? (
                  <p className="font-semibold text-[#102A43]">
                    Official Enquiry Reference ID:{' '}
                    <span className="font-mono bg-white border border-emerald-200 px-2 py-0.5 rounded text-emerald-800">
                      {submissionResult.enquiryRef}
                    </span>
                  </p>
                ) : (
                  <p className="font-semibold">
                    Enquiry Reference ID: Not issued in preview fallback mode.
                  </p>
                )}
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl text-sm">
                <div>
                  <dt className="text-xs text-[#64748B]">Name</dt>
                  <dd className="font-semibold text-[#102A43] mt-0.5">
                    {submissionResult.summary.displayName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#64748B]">Mobile (Masked)</dt>
                  <dd className="font-mono tabular-nums font-semibold text-[#102A43] mt-0.5">
                    +91 {submissionResult.summary.maskedMobile}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-[#64748B]">Subject Category</dt>
                  <dd className="font-semibold text-[#174A85] mt-0.5">
                    {submissionResult.summary.topicOrCourse}
                  </dd>
                </div>
                {submissionResult.summary.organizationName && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-[#64748B]">Institute / Organization</dt>
                    <dd className="font-medium text-[#102A43] mt-0.5">
                      {submissionResult.summary.organizationName}
                    </dd>
                  </div>
                )}
              </dl>

              {whatsappUrl ? (
                <div className="space-y-2">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg ee-btn-orange"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Continue on WhatsApp
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <p className="text-xs text-[#64748B]">
                    Opening WhatsApp drafts your message; it is sent only after you press Send
                    inside WhatsApp.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#64748B] flex items-start gap-2">
                  <Info className="w-4 h-4 text-[#174A85] shrink-0 mt-0.5" />
                  <span>
                    Direct WhatsApp chat link will appear here once the owner confirms the official
                    WhatsApp number.
                  </span>
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer ee-btn-blue"
                >
                  <RotateCcw className="w-4 h-4" />
                  Send Another Message
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/admissions')}
                  className="px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer ee-btn-outline"
                >
                  Go to Admission Enquiry
                </button>
              </div>
            </section>
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              aria-label="General Contact Enquiry Form"
              className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 space-y-6"
            >
              <div className="space-y-1.5 pb-4 border-b border-[#E5E7EB]">
                <h2 className="text-xl font-bold text-[#174A85]">General Contact Enquiry</h2>
                <p className="text-xs text-[#64748B]">
                  Send your message directly to our Varanasi academic desk, student support team,
                  or B2B institutional partner office.
                </p>
              </div>

              {errors.form && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-xs font-medium text-red-900"
                >
                  {errors.form}
                </div>
              )}

              {/* Anti-spam honeypot */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="cnt-website">Leave this field blank</label>
                <input
                  id="cnt-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteHoneypot}
                  onChange={(e) => setWebsiteHoneypot(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="cnt-name"
                    className="block text-xs font-semibold text-[#102A43]"
                  >
                    Full Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="cnt-name"
                    name="fullName"
                    type="text"
                    required
                    autoComplete="name"
                    maxLength={80}
                    placeholder="Your full name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError('fullName');
                    }}
                    aria-invalid={Boolean(errors.fullName)}
                    aria-describedby={errors.fullName ? 'cnt-name-err' : undefined}
                    className={`${inputBaseClass} ${
                      errors.fullName
                        ? 'border-red-600 focus:border-red-700'
                        : 'border-[#E5E7EB] focus:border-[#174A85]'
                    }`}
                  />
                  {errors.fullName && (
                    <p id="cnt-name-err" role="alert" className="text-xs text-red-700">
                      {errors.fullName}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="cnt-mobile"
                    className="block text-xs font-semibold text-[#102A43]"
                  >
                    Mobile Number (India) <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="cnt-mobile"
                    name="mobile"
                    type="tel"
                    inputMode="numeric"
                    required
                    autoComplete="tel"
                    placeholder="10-digit mobile number"
                    value={mobile}
                    onChange={(e) => {
                      setMobile(e.target.value);
                      clearFieldError('mobile');
                    }}
                    aria-invalid={Boolean(errors.mobile)}
                    aria-describedby={errors.mobile ? 'cnt-mobile-err' : undefined}
                    className={`${inputBaseClass} font-mono tabular-nums ${
                      errors.mobile
                        ? 'border-red-600 focus:border-red-700'
                        : 'border-[#E5E7EB] focus:border-[#174A85]'
                    }`}
                  />
                  {errors.mobile && (
                    <p id="cnt-mobile-err" role="alert" className="text-xs text-red-700">
                      {errors.mobile}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="cnt-email"
                    className="block text-xs font-semibold text-[#102A43]"
                  >
                    Email Address <span className="text-[#64748B] font-normal">(Optional)</span>
                  </label>
                  <input
                    id="cnt-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError('email');
                    }}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'cnt-email-err' : undefined}
                    className={`${inputBaseClass} ${
                      errors.email
                        ? 'border-red-600 focus:border-red-700'
                        : 'border-[#E5E7EB] focus:border-[#174A85]'
                    }`}
                  />
                  {errors.email && (
                    <p id="cnt-email-err" role="alert" className="text-xs text-red-700">
                      {errors.email}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="cnt-subject"
                    className="block text-xs font-semibold text-[#102A43]"
                  >
                    Subject Category <span aria-hidden="true">*</span>
                  </label>
                  <select
                    id="cnt-subject"
                    name="subjectCategory"
                    value={subjectCategory}
                    onChange={(e) => {
                      setSubjectCategory(e.target.value as ContactSubjectCategory);
                      clearFieldError('subjectCategory');
                    }}
                    className={`${inputBaseClass} border-[#E5E7EB] focus:border-[#174A85]`}
                  >
                    {ALLOWED_CONTACT_SUBJECTS.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Contextual White-Label B2B Policy Notice & Optional Organization Name */}
              {isInstitutionalSubject && (
                <div className="space-y-4 p-4 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB]">
                  {subjectCategory === WHITE_LABEL_SUBJECT && (
                    <p className="text-xs text-[#102A43] leading-relaxed">
                      <strong>Restricted B2B Commercial Service:</strong> White-Label Study
                      Materials are offered strictly to authorized Empower Educare partners and
                      approved institutional customers under licensing terms. Master source files
                      and branding tools are never exposed publicly.
                    </p>
                  )}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cnt-org"
                      className="block text-xs font-semibold text-[#102A43]"
                    >
                      Institute / Organization Name{' '}
                      <span className="text-[#64748B] font-normal">(Optional)</span>
                    </label>
                    <input
                      id="cnt-org"
                      name="organizationName"
                      type="text"
                      maxLength={120}
                      placeholder="e.g., Your Training Institute or Center Name"
                      value={organizationName}
                      onChange={(e) => {
                        setOrganizationName(e.target.value);
                        clearFieldError('organizationName');
                      }}
                      className={`${inputBaseClass} border-[#E5E7EB] focus:border-[#174A85]`}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="cnt-message"
                  className="block text-xs font-semibold text-[#102A43]"
                >
                  Your Message <span aria-hidden="true">*</span>
                </label>
                <textarea
                  id="cnt-message"
                  name="message"
                  rows={4}
                  required
                  maxLength={1000}
                  placeholder="Share how Empower Educare can assist you..."
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    clearFieldError('message');
                  }}
                  aria-invalid={Boolean(errors.message)}
                  aria-describedby={errors.message ? 'cnt-message-err' : undefined}
                  className={`${inputBaseClass} resize-y ${
                    errors.message
                      ? 'border-red-600 focus:border-red-700'
                      : 'border-[#E5E7EB] focus:border-[#174A85]'
                  }`}
                />
                {errors.message && (
                  <p id="cnt-message-err" role="alert" className="text-xs text-red-700">
                    {errors.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="flex items-start gap-3 cursor-pointer text-xs text-[#102A43] leading-relaxed">
                  <input
                    id="cnt-consent"
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => {
                      setConsentAccepted(e.target.checked);
                      clearFieldError('consentAccepted');
                    }}
                    aria-invalid={Boolean(errors.consentAccepted)}
                    aria-describedby={errors.consentAccepted ? 'cnt-consent-err' : undefined}
                    className="mt-0.5 accent-[#174A85] shrink-0"
                  />
                  <span>
                    I consent to Empower Educare responding to this enquiry via phone, WhatsApp, or
                    email. <span aria-hidden="true">*</span>
                  </span>
                </label>
                {errors.consentAccepted && (
                  <p id="cnt-consent-err" role="alert" className="text-xs text-red-700 pl-6">
                    {errors.consentAccepted}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold rounded-lg cursor-pointer whitespace-nowrap ee-btn-orange disabled:opacity-60"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Contact Enquiry'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/admissions')}
                  className="text-xs font-semibold text-[#174A85] hover:text-[#102A43] hover:underline cursor-pointer"
                >
                  Looking for Course Admissions? →
                </button>
              </div>
            </form>
          )}
        </div>

        {/* RIGHT COLUMN: B2B White-Label Commercial Enquiry Card & Institutional FAQs */}
        <aside className="lg:col-span-5 space-y-6">
          <div
            data-surface="dark"
            className="bg-[#174A85] text-white rounded-xl p-6 space-y-4 border-t-2 border-[#F6A45B]"
          >
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F6A45B]">
              <Building2 className="w-4 h-4 shrink-0" />
              <span>B2B / Institutional Commercial Service</span>
            </div>
            <h2 className="text-lg font-bold text-white">
              White-Label Study Materials for Institutes &amp; Partners
            </h2>
            <p className="text-xs text-[#E5E7EB] leading-relaxed">
              Authorized Empower Educare partners and external training institutes can enquire about
              licensed, institute-branded PDF and PPT study materials. Access to master study
              libraries and deliverables requires partner authorization or verified commercial
              licensing—never public download access.
            </p>
            <button
              type="button"
              onClick={selectWhiteLabelEnquiry}
              className="w-full py-2.5 px-4 text-xs font-bold rounded-lg cursor-pointer ee-btn-orange"
            >
              Enquire About White-Label Study Materials
            </button>
          </div>

          {/* Official Social Channels, 4.7★ Google Reviews & Brand Portals */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0B1F3A]">
                Official Social Channels &amp; Portals
              </h2>
              <a
                href={BRAND_LINKS.googleReviews}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#B45309] hover:underline"
              >
                <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                <span>{BRAND_METRICS.googleRatingDisplay} Google</span>
              </a>
            </div>
            <SocialLinksBar theme="light" size="sm" showLabels />
            <div className="pt-3 border-t border-[#E5E7EB] space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Official Brand Web Portals
              </p>
              <div className="flex flex-col gap-1.5">
                {OFFICIAL_WEB_PORTALS.map((portal) => (
                  <a
                    key={portal.id}
                    href={portal.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#0B1F3A] hover:border-[#174A85] hover:text-[#174A85] transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-[#174A85] shrink-0" />
                      <span>{portal.displayUrl}</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#174A85]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Frequently Asked Questions</span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/policies')}
                className="text-xs font-semibold text-[#174A85] hover:text-[#EA580C] hover:underline cursor-pointer whitespace-nowrap"
              >
                Read All Policies →
              </button>
            </div>
            <div className="divide-y divide-[#E5E7EB]">
              {POLICY_ALIGNED_FAQS.map((faq) => (
                <div key={faq.question} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                  <h3 className="text-sm font-bold text-[#102A43]">{faq.question}</h3>
                  <p className="text-xs text-[#64748B] leading-relaxed">{faq.answer}</p>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[#E5E7EB] flex flex-wrap items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => navigate('/verify')}
                className="font-semibold text-[#174A85] hover:text-[#EA580C] hover:underline cursor-pointer"
              >
                Open Live Certificate Verification →
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

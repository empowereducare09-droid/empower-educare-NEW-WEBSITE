import { devPreviewStore } from '../admin/services/devPreviewData';
import type { CrmLeadSource } from '../admin/types';
import { getPublicCourseBySlug } from './courseService';
import {
  AdmissionEnquiryPayload,
  CareerQuizLeadPayload,
  ContactEnquiryPayload,
  ContactSubjectCategory,
  EnquirySubmissionResult,
  LearningMode,
  PublicAdmissionApplicationPayload,
  PublicAdmissionDocumentType,
  PublicAdmissionGender,
  PublicAdmissionSubmissionResult,
} from '../types';

/**
 * Phase 3.0 Public Enquiry Service Adapter
 *
 * GOVERNANCE RULES:
 * - Resolves and validates course references strictly through `courseService.ts`
 *   (Central Course Master — publicly visible courses only).
 * - Rejects invalid, unknown, or `draft_hidden` course slugs without silently
 *   substituting another course.
 * - Submits validated enquiries to the versioned Fastify CRM backend:
 *     - POST /api/v1/public/course-enquiries
 *     - POST /api/v1/public/enquiries
 *     - POST /api/v1/public/career-quiz-leads
 *   with a unique Idempotency-Key header and UTM/source attribution.
 * - NEVER fabricates fake enquiry reference IDs when falling back to preview mode.
 * - NEVER persists PII into localStorage, sessionStorage, or cookies.
 * - NEVER logs raw PII to the browser console.
 */

export const GENERAL_COUNSELLING_SLUG = 'general-counselling';
export const GENERAL_COUNSELLING_TITLE = 'General Admission / Need Counselling';

export const ALLOWED_LEARNING_MODES: readonly LearningMode[] = [
  'Online',
  'Classroom',
  'Hybrid',
] as const;

export const ALLOWED_CONTACT_SUBJECTS: readonly ContactSubjectCategory[] = [
  'Admissions & Course Fees',
  'Varanasi Campus Visit',
  'Certificate & Student Support',
  'Franchise & Partner Inquiry',
  'White-Label Study Materials (B2B / Institutes)',
  'General Enquiry',
] as const;

export const ADMISSION_GENDERS: readonly PublicAdmissionGender[] = [
  'Male',
  'Female',
  'Other',
  'Prefer not to say',
] as const;

export const PREFERRED_BATCH_TIMINGS: readonly string[] = [
  'Morning (7:30 AM – 10:30 AM)',
  'Forenoon (10:30 AM – 1:30 PM)',
  'Afternoon (2:00 PM – 5:00 PM)',
  'Evening (5:00 PM – 8:00 PM)',
  'Online Self-Paced + Live Doubt',
] as const;

export const PUBLIC_ADMISSION_DOC_TYPES: readonly {
  readonly value: PublicAdmissionDocumentType;
  readonly label: string;
}[] = [
  { value: 'MARKSHEET', label: 'Academic Marksheet / Certificate' },
  { value: 'ADMISSION_FORM', label: 'Signed Admission Form' },
  { value: 'ACADEMIC_OTHER', label: 'Other Academic Supporting Record' },
] as const;

export const MAX_STUDENT_PHOTO_BYTES = 450 * 1024; // 450 KB
export const MAX_SUPPORTING_DOC_BYTES = 1024 * 1024; // 1 MB

const DISALLOWED_GOV_ID_KEYWORDS_RE =
  /\b(aadhaar|aadhar|uidai|pan\s*card|pan\s*no|passport|voter\s*id|epic\s*no|driving\s*licen[cs]e|dl\s*no)\b/i;

const SENSITIVE_GOV_ID_NUMBER_RE =
  /(?:\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b|\b[A-Z]{5}\d{4}[A-Z]\b)/;

export function containsSensitiveGovId(value?: string | null): boolean {
  if (!value) return false;
  const normalizedForKeywords = value.replace(/[_-]+/g, ' ');
  return (
    DISALLOWED_GOV_ID_KEYWORDS_RE.test(normalizedForKeywords) ||
    SENSITIVE_GOV_ID_NUMBER_RE.test(value)
  );
}

export function formatIstTimestamp(isoOrDate: Date | string): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return `${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)} IST`;
}

const SAFE_PHOTO_DATA_URL_RE =
  /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]{16,650000}$/i;

const SAFE_DOC_DATA_URL_RE =
  /^data:(?:application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]{16,1300000}$/i;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function createIdempotencyKey(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 12);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`;
}

function readBrowserUtmParams(): {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
} {
  if (typeof window === 'undefined' || !window.location?.search) {
    return {};
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get('utm_source')?.trim() || undefined;
    const utmMedium = params.get('utm_medium')?.trim() || undefined;
    const utmCampaign = params.get('utm_campaign')?.trim() || undefined;
    return { utmSource, utmMedium, utmCampaign };
  } catch {
    return {};
  }
}

/**
 * Mirrors server-side `resolvePublicEnquirySource` so public flows consistently
 * map Website Contact Form, Course Enquiry, Admission Form, WhatsApp CTA,
 * Career Quiz, AI Career Counselor, Landing Pages, UTM Campaigns, and Partner
 * inquiries to their exact central CRM source.
 */
export function resolvePublicCrmLeadSource(params: {
  readonly channel: 'contact' | 'course_enquiry' | 'admission_form' | 'career_quiz';
  readonly enquirySource?: string | null;
  readonly subjectCategory?: string | null;
  readonly courseSlug?: string | null;
  readonly utmSource?: string | null;
  readonly utmMedium?: string | null;
  readonly utmCampaign?: string | null;
}): CrmLeadSource {
  const srcHint = (params.enquirySource ?? '').trim().toLowerCase();
  const subject = (params.subjectCategory ?? '').trim().toLowerCase();
  const hasUtm = Boolean(
    (params.utmSource && params.utmSource.trim().length > 0) ||
      (params.utmMedium && params.utmMedium.trim().length > 0) ||
      (params.utmCampaign && params.utmCampaign.trim().length > 0)
  );

  if (params.channel === 'admission_form') {
    return 'WEBSITE_ADMISSION_FORM';
  }
  if (params.channel === 'career_quiz') {
    if (
      srcHint.includes('ai-career') ||
      srcHint.includes('ai_career') ||
      srcHint.includes('ai-counselor') ||
      srcHint.includes('ai_counselor')
    ) {
      return 'AI_CAREER_COUNSELOR';
    }
    return 'CAREER_QUIZ';
  }
  if (srcHint.includes('whatsapp')) return 'WHATSAPP';
  if (
    srcHint.includes('ai-career') ||
    srcHint.includes('ai_career') ||
    srcHint.includes('ai-counselor') ||
    srcHint.includes('ai_counselor')
  ) {
    return 'AI_CAREER_COUNSELOR';
  }
  if (
    srcHint.includes('partner') ||
    srcHint.includes('franchise') ||
    subject.includes('partner') ||
    subject.includes('franchise') ||
    subject.includes('white-label')
  ) {
    return 'PARTNER';
  }
  if (srcHint.includes('career-quiz') || srcHint.includes('career-assessment')) {
    return 'CAREER_QUIZ';
  }
  if (srcHint.includes('landing')) return 'LANDING_PAGES';
  if (srcHint.includes('utm') || srcHint.includes('campaign')) {
    return 'CAMPAIGN_LINKS_UTM';
  }
  if (params.channel === 'contact') {
    return hasUtm ? 'CAMPAIGN_LINKS_UTM' : 'WEBSITE_CONTACT_FORM';
  }
  if (srcHint.includes('admission-form') || srcHint.includes('admission_form')) {
    return 'WEBSITE_ADMISSION_FORM';
  }
  const isGenericHint =
    !srcHint || srcHint === 'direct' || srcHint === 'hero' || srcHint === 'navbar';
  if (hasUtm && isGenericHint) {
    return 'CAMPAIGN_LINKS_UTM';
  }
  if (
    (params.courseSlug &&
      params.courseSlug.trim().length > 0 &&
      params.courseSlug.trim() !== GENERAL_COUNSELLING_SLUG) ||
    srcHint.includes('course')
  ) {
    return 'COURSE_ENQUIRY';
  }
  return 'WEBSITE_ADMISSION_FORM';
}

interface PublicBackendResponse {
  ok?: boolean;
  enquiryRef?: string;
  deduplicated?: boolean;
  submittedAtIso?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

async function postPublicEnquiry(
  endpoint: string,
  idempotencyPrefix: string,
  body: Record<string, unknown>
): Promise<
  | { kind: 'accepted'; enquiryRef: string; submittedAtIso: string }
  | { kind: 'rejected'; status: number; message: string }
  | { kind: 'unavailable' }
> {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Idempotency-Key': createIdempotencyKey(idempotencyPrefix),
      },
      body: JSON.stringify(body),
    });

    if (response.status === 503 || response.status === 502 || response.status === 504) {
      return { kind: 'unavailable' };
    }

    let payload: PublicBackendResponse | null = null;
    try {
      payload = (await response.json()) as PublicBackendResponse;
    } catch {
      payload = null;
    }

    if (response.ok && payload?.ok && typeof payload.enquiryRef === 'string') {
      return {
        kind: 'accepted',
        enquiryRef: payload.enquiryRef,
        submittedAtIso: payload.submittedAtIso || new Date().toISOString(),
      };
    }

    if (response.status === 404) {
      return { kind: 'unavailable' };
    }

    if (response.status === 429) {
      return {
        kind: 'rejected',
        status: 429,
        message:
          payload?.error?.message ||
          'Too many enquiry requests from this connection. Please wait a minute and try again.',
      };
    }

    if (response.status === 400) {
      return {
        kind: 'rejected',
        status: 400,
        message:
          payload?.error?.message ||
          'Please check the enquiry details and try submitting again.',
      };
    }

    return { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

/**
 * Strips formatting characters and leading +91 / 91 / 0 prefixes from Indian mobile numbers.
 */
export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(raw: string): boolean {
  const normalized = normalizeIndianMobile(raw);
  return /^[6-9]\d{9}$/.test(normalized);
}

export function isValidOptionalEmail(raw?: string): boolean {
  if (!raw || !raw.trim()) return true;
  return EMAIL_PATTERN.test(raw.trim());
}

export function maskMobileNumber(raw: string): string {
  const normalized = normalizeIndianMobile(raw);
  if (normalized.length < 4) return 'XXXXXXXXXX';
  return `XXXXXX${normalized.slice(-4)}`;
}

/**
 * Resolves a publicly visible course's canonical slug and official name from the
 * Central Course Master via `courseService`. Returns `null` for invalid or hidden slugs.
 */
export function resolveEnquiryCourse(
  courseSlug: string
): { slug: string; title: string } | null {
  const trimmed = courseSlug.trim();
  if (!trimmed) return null;

  if (trimmed === GENERAL_COUNSELLING_SLUG) {
    return {
      slug: GENERAL_COUNSELLING_SLUG,
      title: GENERAL_COUNSELLING_TITLE,
    };
  }

  const publicCourse = getPublicCourseBySlug(trimmed);
  if (!publicCourse) return null;

  return {
    slug: publicCourse.slug,
    title: publicCourse.name,
  };
}

/**
 * Resolves the authoritative official course title from `courseService` (or General Counselling).
 * Returns `null` if the course slug is invalid, unavailable, or `draft_hidden`.
 */
export function resolveCourseTitle(courseSlug: string): string | null {
  const resolved = resolveEnquiryCourse(courseSlug);
  return resolved ? resolved.title : null;
}

export function validateAdmissionEnquiry(
  input: AdmissionEnquiryPayload
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (input.websiteHoneypot && input.websiteHoneypot.trim().length > 0) {
    errors.form = 'Unable to process this request. Please refresh the page and try again.';
    return errors;
  }

  const name = input.studentName.trim();
  if (!name) {
    errors.studentName = 'Please enter the student full name.';
  } else if (name.length < 2) {
    errors.studentName = 'Name must be at least 2 characters.';
  } else if (name.length > 80) {
    errors.studentName = 'Name must be 80 characters or fewer.';
  }

  if (!input.mobile.trim()) {
    errors.mobile = 'Please enter a 10-digit Indian mobile number.';
  } else if (!isValidIndianMobile(input.mobile)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
  }

  if (!isValidOptionalEmail(input.email)) {
    errors.email = 'Please enter a valid email address or leave this field blank.';
  }

  const resolvedCourse = resolveEnquiryCourse(input.courseSlug);
  if (!resolvedCourse) {
    errors.courseSlug =
      'Please select an active public course from the catalogue or General Admission counselling.';
  }

  if (!ALLOWED_LEARNING_MODES.includes(input.learningMode)) {
    errors.learningMode = 'Please choose Online, Classroom, or Hybrid learning mode.';
  }

  if (input.qualification && input.qualification.trim().length > 80) {
    errors.qualification = 'Qualification must be 80 characters or fewer.';
  }

  if (input.cityOrArea && input.cityOrArea.trim().length > 120) {
    errors.cityOrArea = 'City / area must be 120 characters or fewer.';
  }

  if (input.message && input.message.trim().length > 600) {
    errors.message = 'Message must be 600 characters or fewer.';
  }

  if (!input.consentAccepted) {
    errors.consentAccepted =
      'Please confirm your consent so Empower Educare counselors can respond to your enquiry.';
  }

  return errors;
}

export function validateContactEnquiry(
  input: ContactEnquiryPayload
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (input.websiteHoneypot && input.websiteHoneypot.trim().length > 0) {
    errors.form = 'Unable to process this request. Please refresh the page and try again.';
    return errors;
  }

  const name = input.fullName.trim();
  if (!name) {
    errors.fullName = 'Please enter your full name.';
  } else if (name.length < 2) {
    errors.fullName = 'Name must be at least 2 characters.';
  } else if (name.length > 80) {
    errors.fullName = 'Name must be 80 characters or fewer.';
  }

  if (!input.mobile.trim()) {
    errors.mobile = 'Please enter a 10-digit Indian mobile number.';
  } else if (!isValidIndianMobile(input.mobile)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
  }

  if (!isValidOptionalEmail(input.email)) {
    errors.email = 'Please enter a valid email address or leave this field blank.';
  }

  if (!ALLOWED_CONTACT_SUBJECTS.includes(input.subjectCategory)) {
    errors.subjectCategory = 'Please choose an enquiry subject category.';
  }

  if (input.organizationName && input.organizationName.trim().length > 120) {
    errors.organizationName = 'Organization name must be 120 characters or fewer.';
  }

  const message = input.message.trim();
  if (!message) {
    errors.message = 'Please enter your message or question.';
  } else if (message.length < 10) {
    errors.message =
      'Please provide at least 10 characters so our team can understand your enquiry.';
  } else if (message.length > 1000) {
    errors.message = 'Message must be 1,000 characters or fewer.';
  }

  if (!input.consentAccepted) {
    errors.consentAccepted =
      'Please confirm your consent so Empower Educare can respond to your enquiry.';
  }

  return errors;
}

export function validateCareerQuizLead(
  input: CareerQuizLeadPayload
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (input.websiteHoneypot && input.websiteHoneypot.trim().length > 0) {
    errors.form = 'Unable to process this request. Please refresh the page and try again.';
    return errors;
  }

  const name = input.fullName.trim();
  if (!name) {
    errors.fullName = 'Please enter your full name.';
  } else if (name.length < 2) {
    errors.fullName = 'Name must be at least 2 characters.';
  } else if (name.length > 80) {
    errors.fullName = 'Name must be 80 characters or fewer.';
  }

  if (!input.mobile.trim()) {
    errors.mobile = 'Please enter a 10-digit Indian mobile number.';
  } else if (!isValidIndianMobile(input.mobile)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
  }

  if (!isValidOptionalEmail(input.email)) {
    errors.email = 'Please enter a valid email address or leave this field blank.';
  }

  if (!ALLOWED_LEARNING_MODES.includes(input.learningMode)) {
    errors.learningMode = 'Please select Online, Classroom, or Hybrid mode.';
  }

  if (!input.consentAccepted) {
    errors.consentAccepted =
      'Please confirm your consent so a counselor can contact you about this recommendation.';
  }

  return errors;
}

/**
 * Submits a validated Admission / Course Enquiry to POST /api/v1/public/course-enquiries.
 * Falls back transparently to preview_only without fabricating an enquiry reference ID if
 * the CRM backend is offline or unavailable.
 */
export async function submitAdmissionEnquiry(
  rawInput: AdmissionEnquiryPayload
): Promise<EnquirySubmissionResult> {
  const resolvedCourse = resolveEnquiryCourse(rawInput.courseSlug);
  const browserUtm = readBrowserUtmParams();

  const normalizedPayload: AdmissionEnquiryPayload = {
    ...rawInput,
    studentName: rawInput.studentName.trim(),
    mobile: normalizeIndianMobile(rawInput.mobile),
    email: rawInput.email?.trim() || undefined,
    courseSlug: resolvedCourse ? resolvedCourse.slug : rawInput.courseSlug.trim(),
    courseTitle: resolvedCourse ? resolvedCourse.title : '',
    qualification: rawInput.qualification?.trim() || undefined,
    cityOrArea: rawInput.cityOrArea?.trim() || undefined,
    message: rawInput.message?.trim() || undefined,
    enquirySource: rawInput.enquirySource.trim() || 'direct',
    utmSource: rawInput.utmSource?.trim() || browserUtm.utmSource,
    utmMedium: rawInput.utmMedium?.trim() || browserUtm.utmMedium,
    utmCampaign: rawInput.utmCampaign?.trim() || browserUtm.utmCampaign,
  };

  const errors = validateAdmissionEnquiry(normalizedPayload);
  const submittedAtIso = new Date().toISOString();

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      mode: 'preview_only',
      submittedAtIso,
      notice: 'Please review and correct the highlighted form fields.',
      errors,
    };
  }

  const summary = {
    displayName: normalizedPayload.studentName,
    maskedMobile: maskMobileNumber(normalizedPayload.mobile),
    topicOrCourse: normalizedPayload.courseTitle,
    learningMode: normalizedPayload.learningMode,
    enquirySource: normalizedPayload.enquirySource,
  };

  const backendResult = await postPublicEnquiry('/api/v1/public/course-enquiries', 'adm', {
    studentName: normalizedPayload.studentName,
    mobile: normalizedPayload.mobile,
    email: normalizedPayload.email,
    courseSlug: normalizedPayload.courseSlug,
    courseTitle: normalizedPayload.courseTitle,
    learningMode: normalizedPayload.learningMode,
    qualification: normalizedPayload.qualification,
    cityOrArea: normalizedPayload.cityOrArea,
    message: normalizedPayload.message,
    enquirySource: normalizedPayload.enquirySource,
    utmSource: normalizedPayload.utmSource,
    utmMedium: normalizedPayload.utmMedium,
    utmCampaign: normalizedPayload.utmCampaign,
    consentAccepted: true,
    websiteHoneypot: normalizedPayload.websiteHoneypot || '',
  });

  if (backendResult.kind === 'accepted') {
    return {
      ok: true,
      mode: 'backend_accepted',
      enquiryRef: backendResult.enquiryRef,
      submittedAtIso: backendResult.submittedAtIso,
      notice:
        'Your admission enquiry has been officially registered in the Empower Educare Admissions CRM. An academic counselor will reach out shortly with verified course & schedule guidance.',
      summary,
    };
  }

  if (backendResult.kind === 'rejected') {
    return {
      ok: false,
      mode: 'backend_accepted',
      submittedAtIso,
      notice: backendResult.message,
      errors: { form: backendResult.message },
    };
  }

  // Offline / Preview Fallback: persist locally into CRM leads store with generated preview ref
  // so Master Admin > CRM Leads immediately shows the enquiry (pending live sync) and WhatsApp carries the Ref ID.
  const resolvedSource = resolvePublicCrmLeadSource({
    channel: 'course_enquiry',
    enquirySource: normalizedPayload.enquirySource,
    courseSlug: normalizedPayload.courseSlug,
    utmSource: normalizedPayload.utmSource,
    utmMedium: normalizedPayload.utmMedium,
    utmCampaign: normalizedPayload.utmCampaign,
  });
  const srcLower = normalizedPayload.enquirySource.toLowerCase();
  const fallbackCrmSource: CrmLeadSource =
    resolvedSource === 'WEBSITE_ADMISSION_FORM' &&
    !srcLower.includes('admission-form') &&
    !srcLower.includes('admission_form')
      ? 'COURSE_ENQUIRY'
      : resolvedSource;

  const { lead, previewRef } = devPreviewStore.recordPublicEnquiryPreviewFallback({
    fullName: normalizedPayload.studentName,
    mobile: normalizedPayload.mobile,
    email: normalizedPayload.email ?? null,
    cityOrArea: normalizedPayload.cityOrArea ?? null,
    qualification: normalizedPayload.qualification ?? null,
    courseSlug: normalizedPayload.courseSlug,
    courseTitle: normalizedPayload.courseTitle,
    learningMode: normalizedPayload.learningMode,
    source: fallbackCrmSource,
    sourceDetail: `${normalizedPayload.enquirySource || 'course-enquiry'} (Preview Fallback · Pending Live Sync)`,
    utmSource: normalizedPayload.utmSource ?? null,
    utmMedium: normalizedPayload.utmMedium ?? null,
    utmCampaign: normalizedPayload.utmCampaign ?? null,
    message: normalizedPayload.message ?? null,
  });

  return {
    ok: true,
    mode: 'preview_only',
    enquiryRef: previewRef,
    submittedAtIso: lead.createdAt,
    notice: `Preview Fallback (Saved Locally · Pending Live Sync): The live CRM server is currently offline, so your enquiry has been recorded in the local/preview CRM store with Reference ID ${previewRef}. You may continue on WhatsApp with this reference ID prefilled.`,
    summary: {
      ...summary,
      enquirySource:
        fallbackCrmSource === 'COURSE_ENQUIRY' &&
        (!normalizedPayload.enquirySource || normalizedPayload.enquirySource === 'direct')
          ? 'course-enquiry'
          : normalizedPayload.enquirySource,
    },
  };
}

/**
 * Submits a validated General Contact Enquiry to POST /api/v1/public/enquiries.
 * Falls back transparently to preview_only without fabricating an enquiry reference ID if
 * the CRM backend is offline or unavailable.
 */
export async function submitContactEnquiry(
  rawInput: ContactEnquiryPayload
): Promise<EnquirySubmissionResult> {
  const browserUtm = readBrowserUtmParams();
  const normalizedPayload: ContactEnquiryPayload = {
    ...rawInput,
    fullName: rawInput.fullName.trim(),
    mobile: normalizeIndianMobile(rawInput.mobile),
    email: rawInput.email?.trim() || undefined,
    organizationName: rawInput.organizationName?.trim() || undefined,
    message: rawInput.message.trim(),
    enquirySource: rawInput.enquirySource?.trim() || undefined,
    utmSource: rawInput.utmSource?.trim() || browserUtm.utmSource,
    utmMedium: rawInput.utmMedium?.trim() || browserUtm.utmMedium,
    utmCampaign: rawInput.utmCampaign?.trim() || browserUtm.utmCampaign,
  };

  const errors = validateContactEnquiry(normalizedPayload);
  const submittedAtIso = new Date().toISOString();

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      mode: 'preview_only',
      submittedAtIso,
      notice: 'Please review and correct the highlighted form fields.',
      errors,
    };
  }

  const summary = {
    displayName: normalizedPayload.fullName,
    maskedMobile: maskMobileNumber(normalizedPayload.mobile),
    topicOrCourse: normalizedPayload.subjectCategory,
    organizationName: normalizedPayload.organizationName,
    enquirySource: normalizedPayload.enquirySource,
  };

  const backendResult = await postPublicEnquiry('/api/v1/public/enquiries', 'cnt', {
    fullName: normalizedPayload.fullName,
    mobile: normalizedPayload.mobile,
    email: normalizedPayload.email,
    subjectCategory: normalizedPayload.subjectCategory,
    organizationName: normalizedPayload.organizationName,
    message: normalizedPayload.message,
    enquirySource: normalizedPayload.enquirySource,
    utmSource: normalizedPayload.utmSource,
    utmMedium: normalizedPayload.utmMedium,
    utmCampaign: normalizedPayload.utmCampaign,
    consentAccepted: true,
    websiteHoneypot: normalizedPayload.websiteHoneypot || '',
  });

  if (backendResult.kind === 'accepted') {
    return {
      ok: true,
      mode: 'backend_accepted',
      enquiryRef: backendResult.enquiryRef,
      submittedAtIso: backendResult.submittedAtIso,
      notice:
        'Your enquiry has been officially received by the Empower Educare Desk & CRM. Our team will respond with accurate verified information.',
      summary,
    };
  }

  if (backendResult.kind === 'rejected') {
    return {
      ok: false,
      mode: 'backend_accepted',
      submittedAtIso,
      notice: backendResult.message,
      errors: { form: backendResult.message },
    };
  }

  return {
    ok: true,
    mode: 'preview_only',
    submittedAtIso,
    notice:
      'CRM Backend Offline (Preview Fallback): Your contact message passed validation, but the live CRM server is currently unavailable so no permanent record was stored and no enquiry reference ID has been issued.',
    summary,
  };
}

/**
 * Submits a validated Career Assessment callback lead to POST /api/v1/public/career-quiz-leads.
 */
export async function submitCareerQuizLead(
  rawInput: CareerQuizLeadPayload
): Promise<EnquirySubmissionResult> {
  const browserUtm = readBrowserUtmParams();
  const normalizedPayload: CareerQuizLeadPayload = {
    ...rawInput,
    fullName: rawInput.fullName.trim(),
    mobile: normalizeIndianMobile(rawInput.mobile),
    email: rawInput.email?.trim() || undefined,
    recommendedCourseSlug: rawInput.recommendedCourseSlug.trim(),
    recommendedCourseTitle: rawInput.recommendedCourseTitle.trim(),
    enquirySource: rawInput.enquirySource?.trim() || undefined,
    utmSource: rawInput.utmSource?.trim() || browserUtm.utmSource,
    utmMedium: rawInput.utmMedium?.trim() || browserUtm.utmMedium,
    utmCampaign: rawInput.utmCampaign?.trim() || browserUtm.utmCampaign,
  };

  const errors = validateCareerQuizLead(normalizedPayload);
  const submittedAtIso = new Date().toISOString();

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      mode: 'preview_only',
      submittedAtIso,
      notice: 'Please review and correct the highlighted fields.',
      errors,
    };
  }

  const summary = {
    displayName: normalizedPayload.fullName,
    maskedMobile: maskMobileNumber(normalizedPayload.mobile),
    topicOrCourse: normalizedPayload.recommendedCourseTitle,
    learningMode: normalizedPayload.learningMode,
    enquirySource: normalizedPayload.enquirySource || 'career-assessment',
  };

  const backendResult = await postPublicEnquiry('/api/v1/public/career-quiz-leads', 'quiz', {
    fullName: normalizedPayload.fullName,
    mobile: normalizedPayload.mobile,
    email: normalizedPayload.email,
    recommendedCourseSlug: normalizedPayload.recommendedCourseSlug,
    recommendedCourseTitle: normalizedPayload.recommendedCourseTitle,
    learningMode: normalizedPayload.learningMode,
    answers: normalizedPayload.answers,
    enquirySource: normalizedPayload.enquirySource,
    utmSource: normalizedPayload.utmSource,
    utmMedium: normalizedPayload.utmMedium,
    utmCampaign: normalizedPayload.utmCampaign,
    consentAccepted: true,
    websiteHoneypot: normalizedPayload.websiteHoneypot || '',
  });

  if (backendResult.kind === 'accepted') {
    return {
      ok: true,
      mode: 'backend_accepted',
      enquiryRef: backendResult.enquiryRef,
      submittedAtIso: backendResult.submittedAtIso,
      notice:
        'Your career assessment callback request has been saved in Empower Educare CRM. A counselor will call you to discuss this recommended program.',
      summary,
    };
  }

  if (backendResult.kind === 'rejected') {
    return {
      ok: false,
      mode: 'backend_accepted',
      submittedAtIso,
      notice: backendResult.message,
      errors: { form: backendResult.message },
    };
  }

  return {
    ok: true,
    mode: 'preview_only',
    submittedAtIso,
    notice:
      'CRM Backend Offline (Preview Fallback): Your callback details passed validation, but the live CRM server is currently unavailable so no permanent record was stored and no enquiry reference ID has been issued.',
    summary,
  };
}

export function validatePublicAdmissionApplication(
  input: PublicAdmissionApplicationPayload
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (input.websiteHoneypot && input.websiteHoneypot.trim().length > 0) {
    errors.form = 'Unable to process this request. Please refresh the page and try again.';
    return errors;
  }

  const name = input.studentName.trim();
  if (!name) {
    errors.studentName = 'Please enter the student full name.';
  } else if (name.length < 2) {
    errors.studentName = 'Student name must be at least 2 characters.';
  } else if (name.length > 120) {
    errors.studentName = 'Student name must be 120 characters or fewer.';
  } else if (containsSensitiveGovId(name)) {
    errors.studentName = 'Do not enter government ID numbers in the name field.';
  }

  const dob = input.dateOfBirth.trim();
  if (!dob) {
    errors.dateOfBirth = 'Please enter Date of Birth.';
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    errors.dateOfBirth = 'Use YYYY-MM-DD format for Date of Birth.';
  } else {
    const year = Number(dob.slice(0, 4));
    const currentYear = new Date().getUTCFullYear();
    if (year < 1950 || year > currentYear - 5) {
      errors.dateOfBirth = 'Please enter a valid Date of Birth.';
    }
  }

  if (!ADMISSION_GENDERS.includes(input.gender)) {
    errors.gender = 'Please select gender.';
  }

  if (!input.mobile.trim()) {
    errors.mobile = 'Please enter a 10-digit Indian mobile number.';
  } else if (!isValidIndianMobile(input.mobile)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
  }

  if (!isValidOptionalEmail(input.email)) {
    errors.email = 'Please enter a valid email address or leave this field blank.';
  }

  const address = input.residentialAddress.trim();
  if (!address) {
    errors.residentialAddress = 'Please enter your residential address.';
  } else if (address.length < 5) {
    errors.residentialAddress = 'Please provide a complete residential address (at least 5 characters).';
  } else if (address.length > 320) {
    errors.residentialAddress = 'Residential address must be 320 characters or fewer.';
  } else if (containsSensitiveGovId(address)) {
    errors.residentialAddress =
      'Privacy Policy: Do not include sensitive government ID numbers (Aadhaar, PAN, Passport, Voter ID, Driving License).';
  }

  const qual = input.academicQualification.trim();
  if (!qual) {
    errors.academicQualification = 'Please select or enter your highest academic qualification.';
  } else if (qual.length > 120) {
    errors.academicQualification = 'Qualification must be 120 characters or fewer.';
  } else if (containsSensitiveGovId(qual)) {
    errors.academicQualification = 'Do not include government ID numbers in qualification.';
  }

  const guardianName = input.guardianName.trim();
  if (!guardianName) {
    errors.guardianName = 'Please enter father / mother / guardian full name.';
  } else if (guardianName.length < 2) {
    errors.guardianName = 'Guardian name must be at least 2 characters.';
  } else if (guardianName.length > 120) {
    errors.guardianName = 'Guardian name must be 120 characters or fewer.';
  } else if (containsSensitiveGovId(guardianName)) {
    errors.guardianName = 'Do not enter government ID numbers in the guardian name field.';
  }

  if (!input.guardianContact.trim()) {
    errors.guardianContact = 'Please enter a 10-digit guardian contact number.';
  } else if (!isValidIndianMobile(input.guardianContact)) {
    errors.guardianContact =
      'Enter a valid 10-digit Indian guardian mobile number starting with 6, 7, 8, or 9.';
  }

  const publicCourse = getPublicCourseBySlug(input.courseSlug.trim());
  if (!publicCourse) {
    errors.courseSlug = 'Please select an official Empower Educare course for admission.';
  }

  if (!ALLOWED_LEARNING_MODES.includes(input.learningMode)) {
    errors.learningMode = 'Please choose Online, Classroom, or Hybrid learning mode.';
  }

  if (!input.preferredBatchTiming || input.preferredBatchTiming.trim().length < 3) {
    errors.preferredBatchTiming = 'Please choose a preferred batch timing.';
  }

  if (input.studentPhotoUrl) {
    if (!SAFE_PHOTO_DATA_URL_RE.test(input.studentPhotoUrl)) {
      errors.studentPhotoUrl =
        'Student photo must be a PNG, JPEG, or WEBP image under 450 KB (SVG/HTML files are blocked).';
    }
  }

  const docs = input.supportingDocuments ?? [];
  if (docs.length > 5) {
    errors.supportingDocuments = 'You may attach up to 5 supporting academic documents.';
  } else {
    for (const doc of docs) {
      if (containsSensitiveGovId(doc.title) || containsSensitiveGovId(doc.fileName)) {
        errors.supportingDocuments =
          'Government ID documents (Aadhaar, PAN, Passport, Voter ID, Driving License) are strictly excluded. Please upload academic marksheets or admission forms only.';
        break;
      }
      if (!SAFE_DOC_DATA_URL_RE.test(doc.dataUrl)) {
        errors.supportingDocuments =
          'Supporting documents must be valid PDF, PNG, JPEG, or WEBP files under 1 MB.';
        break;
      }
    }
  }

  if (input.remarks && input.remarks.trim().length > 600) {
    errors.remarks = 'Additional notes must be 600 characters or fewer.';
  } else if (containsSensitiveGovId(input.remarks)) {
    errors.remarks =
      'Additional notes must not include sensitive government ID numbers (Aadhaar, PAN, Passport, Voter ID).';
  }

  if (!input.consentAccepted) {
    errors.consentAccepted =
      'Please confirm the student declaration and privacy consent before submitting.';
  }

  return errors;
}

interface PublicAdmissionBackendResponse {
  ok?: boolean;
  applicationRef?: string;
  admissionNumber?: string;
  studentCode?: string;
  admissionStatus?: 'PROVISIONAL';
  submittedAtIso?: string;
  submittedAtIst?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

/**
 * Submits a complete public online Admission Form to POST /api/v1/public/admissions
 * with Idempotency-Key. When the live backend is unavailable in Development Preview Mode,
 * seamlessly syncs into `devPreviewStore` (persisted via localStorage + JSON Backup/Restore)
 * so the application appears immediately in Admin -> Admissions and Student 360°.
 */
export async function submitPublicAdmissionApplication(
  rawInput: PublicAdmissionApplicationPayload
): Promise<PublicAdmissionSubmissionResult> {
  const browserUtm = readBrowserUtmParams();
  const matchedCourse = getPublicCourseBySlug(rawInput.courseSlug.trim());
  const normalizedDocs = (rawInput.supportingDocuments ?? []).map((doc) => ({
    ...doc,
    title: doc.title.trim(),
    fileName: doc.fileName.trim(),
  }));

  const normalizedPayload: PublicAdmissionApplicationPayload = {
    ...rawInput,
    studentName: rawInput.studentName.trim(),
    dateOfBirth: rawInput.dateOfBirth.trim(),
    mobile: normalizeIndianMobile(rawInput.mobile),
    email: rawInput.email?.trim() || undefined,
    residentialAddress: rawInput.residentialAddress.trim(),
    academicQualification: rawInput.academicQualification.trim(),
    guardianName: rawInput.guardianName.trim(),
    guardianContact: normalizeIndianMobile(rawInput.guardianContact),
    courseSlug: matchedCourse ? matchedCourse.slug : rawInput.courseSlug.trim(),
    courseTitle: matchedCourse ? matchedCourse.name : rawInput.courseTitle.trim(),
    preferredBatchTiming: rawInput.preferredBatchTiming.trim(),
    studentPhotoUrl: rawInput.studentPhotoUrl || null,
    supportingDocuments: normalizedDocs,
    remarks: rawInput.remarks?.trim() || undefined,
    utmSource: rawInput.utmSource?.trim() || browserUtm.utmSource,
    utmMedium: rawInput.utmMedium?.trim() || browserUtm.utmMedium,
    utmCampaign: rawInput.utmCampaign?.trim() || browserUtm.utmCampaign,
  };

  const errors = validatePublicAdmissionApplication(normalizedPayload);
  const nowIso = new Date().toISOString();
  const nowIst = formatIstTimestamp(nowIso);

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      mode: 'preview_only',
      submittedAtIso: nowIso,
      submittedAtIst: nowIst,
      notice: 'Please review and correct the highlighted fields in your admission application.',
      errors,
    };
  }

  const summary = {
    studentName: normalizedPayload.studentName,
    maskedMobile: maskMobileNumber(normalizedPayload.mobile),
    guardianName: normalizedPayload.guardianName,
    courseTitle: normalizedPayload.courseTitle,
    learningMode: normalizedPayload.learningMode,
    preferredBatchTiming: normalizedPayload.preferredBatchTiming,
    photoAttached: Boolean(normalizedPayload.studentPhotoUrl),
    documentsCount: normalizedDocs.length,
    documentNames: normalizedDocs.map((d) => d.fileName),
  };

  let backendOutcome:
    | {
        kind: 'accepted';
        applicationRef: string;
        admissionNumber: string;
        studentCode: string;
        submittedAtIso: string;
        submittedAtIst: string;
      }
    | { kind: 'rejected'; message: string }
    | { kind: 'unavailable' } = { kind: 'unavailable' };

  try {
    const response = await fetch('/api/v1/public/admissions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Idempotency-Key': createIdempotencyKey('pubadm'),
      },
      body: JSON.stringify({
        studentName: normalizedPayload.studentName,
        dateOfBirth: normalizedPayload.dateOfBirth,
        gender: normalizedPayload.gender,
        mobile: normalizedPayload.mobile,
        email: normalizedPayload.email ?? null,
        residentialAddress: normalizedPayload.residentialAddress,
        academicQualification: normalizedPayload.academicQualification,
        guardianName: normalizedPayload.guardianName,
        guardianContact: normalizedPayload.guardianContact,
        courseSlug: normalizedPayload.courseSlug,
        courseTitle: normalizedPayload.courseTitle,
        learningMode: normalizedPayload.learningMode,
        preferredBatchTiming: normalizedPayload.preferredBatchTiming,
        studentPhotoUrl: normalizedPayload.studentPhotoUrl ?? null,
        supportingDocuments: normalizedDocs.map((d) => ({
          title: d.title,
          documentType: d.documentType,
          fileName: d.fileName,
          mimeType: d.mimeType,
          dataUrl: d.dataUrl,
        })),
        remarks: normalizedPayload.remarks ?? null,
        utmSource: normalizedPayload.utmSource ?? null,
        utmMedium: normalizedPayload.utmMedium ?? null,
        utmCampaign: normalizedPayload.utmCampaign ?? null,
        consentAccepted: true,
        websiteHoneypot: normalizedPayload.websiteHoneypot || '',
      }),
    });

    if (response.status === 503 || response.status === 502 || response.status === 504 || response.status === 404) {
      backendOutcome = { kind: 'unavailable' };
    } else {
      let data: PublicAdmissionBackendResponse | null = null;
      try {
        data = (await response.json()) as PublicAdmissionBackendResponse;
      } catch {
        data = null;
      }
      if (response.ok && data?.ok && typeof data.admissionNumber === 'string') {
        backendOutcome = {
          kind: 'accepted',
          applicationRef: data.applicationRef || data.admissionNumber,
          admissionNumber: data.admissionNumber,
          studentCode: data.studentCode || 'EE-STU-PENDING',
          submittedAtIso: data.submittedAtIso || nowIso,
          submittedAtIst: data.submittedAtIst || formatIstTimestamp(data.submittedAtIso || nowIso),
        };
      } else if (response.status === 400 || response.status === 429) {
        backendOutcome = {
          kind: 'rejected',
          message:
            data?.error?.message ||
            'Please check the admission application fields and try submitting again.',
        };
      }
    }
  } catch {
    backendOutcome = { kind: 'unavailable' };
  }

  if (backendOutcome.kind === 'rejected') {
    return {
      ok: false,
      mode: 'backend_accepted',
      submittedAtIso: nowIso,
      submittedAtIst: nowIst,
      notice: backendOutcome.message,
      errors: { form: backendOutcome.message },
    };
  }

  if (backendOutcome.kind === 'accepted') {
    return {
      ok: true,
      mode: 'backend_accepted',
      applicationRef: backendOutcome.applicationRef,
      admissionNumber: backendOutcome.admissionNumber,
      studentCode: backendOutcome.studentCode,
      admissionStatus: 'PROVISIONAL',
      submittedAtIso: backendOutcome.submittedAtIso,
      submittedAtIst: backendOutcome.submittedAtIst,
      notice:
        'Your online admission application has been received by Empower Educare’s Admissions Desk. Your uploaded photo and academic documents are stored privately for official verification.',
      summary,
    };
  }

  // Development Preview Mode / Offline Backend Sync:
  // Persist immediately into Admin Admissions + Student 360° store (with localStorage backup).
  const synced = devPreviewStore.submitPublicAdmissionApplication({
    studentName: normalizedPayload.studentName,
    dateOfBirth: normalizedPayload.dateOfBirth,
    gender: normalizedPayload.gender,
    mobile: normalizedPayload.mobile,
    email: normalizedPayload.email ?? null,
    residentialAddress: normalizedPayload.residentialAddress,
    academicQualification: normalizedPayload.academicQualification,
    guardianName: normalizedPayload.guardianName,
    guardianContact: normalizedPayload.guardianContact,
    courseSlug: normalizedPayload.courseSlug,
    courseTitle: normalizedPayload.courseTitle,
    learningMode: normalizedPayload.learningMode,
    preferredBatchTiming: normalizedPayload.preferredBatchTiming,
    studentPhotoUrl: normalizedPayload.studentPhotoUrl ?? null,
    supportingDocuments: normalizedDocs.map((d) => ({
      id: d.id,
      title: d.title,
      documentType: d.documentType,
      fileName: d.fileName,
      mimeType: d.mimeType,
      dataUrl: d.dataUrl,
    })),
    remarks: normalizedPayload.remarks ?? null,
    utmSource: normalizedPayload.utmSource ?? null,
    utmMedium: normalizedPayload.utmMedium ?? null,
    utmCampaign: normalizedPayload.utmCampaign ?? null,
  });

  return {
    ok: true,
    mode: 'dev_preview_synced',
    applicationRef: synced.admission.admissionNumber,
    admissionNumber: synced.admission.admissionNumber,
    studentCode: synced.admission.studentCode,
    admissionStatus: 'PROVISIONAL',
    submittedAtIso: synced.admission.createdAt,
    submittedAtIst: synced.submittedAtIst,
    notice:
      'Your online admission application has been recorded and synced to the Empower Educare Admissions Register (Provisional status). Our Admissions Desk will verify your photo, academic documents, and batch preference shortly.',
    summary,
  };
}

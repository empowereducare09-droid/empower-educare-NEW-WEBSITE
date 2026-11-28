import { BRAND_CONTACT } from '../data/brandConfig';

/**
 * Centralized Institutional Contact & WhatsApp Configuration
 *
 * Synced directly with `src/data/brandConfig.ts` to preserve all verified
 * Primary (+91 80812 11830) and Secondary (+91 80817 26401) WhatsApp &
 * Helpline numbers while keeping unconfirmed fields cleanly nullable.
 */

export interface CampusContactConfig {
  instituteName: string;
  cityRegionCountry: string;
  streetAddress: string | null;
  googleMapsUrl: string | null;
  phoneDisplay: string | null;
  phoneHref: string | null;
  secondaryPhoneDisplay: string | null;
  secondaryPhoneHref: string | null;
  /** Digits-only E.164 Primary WhatsApp number. */
  whatsappNumberE164: string | null;
  whatsappDisplay: string | null;
  /** Digits-only E.164 Secondary WhatsApp support number. */
  secondaryWhatsappNumberE164: string | null;
  secondaryWhatsappDisplay: string | null;
  email: string | null;
  workingHours: string | null;
}

export const CAMPUS_CONTACT: CampusContactConfig = {
  instituteName: BRAND_CONTACT.brandName,
  cityRegionCountry: BRAND_CONTACT.campusArea,
  streetAddress: 'Nichibagh, Varanasi, Uttar Pradesh',
  googleMapsUrl: null,
  phoneDisplay: BRAND_CONTACT.primaryWhatsApp.display,
  phoneHref: BRAND_CONTACT.primaryWhatsApp.telHref,
  secondaryPhoneDisplay: BRAND_CONTACT.secondaryWhatsApp.display,
  secondaryPhoneHref: BRAND_CONTACT.secondaryWhatsApp.telHref,
  whatsappNumberE164: BRAND_CONTACT.primaryWhatsApp.e164,
  whatsappDisplay: BRAND_CONTACT.primaryWhatsApp.display,
  secondaryWhatsappNumberE164: BRAND_CONTACT.secondaryWhatsApp.e164,
  secondaryWhatsappDisplay: BRAND_CONTACT.secondaryWhatsApp.display,
  email: null,
  workingHours: null,
};

export const OFFICIAL_WHATSAPP_QUICK_MESSAGE =
  'Namaste Empower Educare Team, I would like to enquire about your courses, fees, and upcoming batches. Please share the details.';

export function getOfficialWhatsAppQuickConnectUrl(customMessage?: string): string {
  return (
    buildWhatsAppUrl(
      CAMPUS_CONTACT.whatsappNumberE164,
      customMessage ?? OFFICIAL_WHATSAPP_QUICK_MESSAGE
    ) ?? BRAND_CONTACT.primaryWhatsApp.url
  );
}

export function getSecondaryWhatsAppSupportUrl(customMessage?: string): string {
  return (
    buildWhatsAppUrl(
      CAMPUS_CONTACT.secondaryWhatsappNumberE164,
      customMessage ??
        'Namaste Empower Educare Support Desk, I would like assistance regarding courses or campus guidance.'
    ) ?? BRAND_CONTACT.secondaryWhatsApp.url
  );
}

export interface WhatsAppMessageContext {
  enquiryKind: 'admission' | 'contact';
  courseTitle?: string;
  learningMode?: string;
  studentName?: string;
  subjectCategory?: string;
  organizationName?: string;
  note?: string;
  enquiryRef?: string | null;
}

/**
 * Builds a clean, human-readable prefilled WhatsApp draft message carrying
 * relevant course, learning-mode, subject, and enquiry reference ID context.
 */
export function buildWhatsAppMessage(ctx: WhatsAppMessageContext): string {
  const lines: string[] = [];

  if (ctx.enquiryKind === 'admission') {
    lines.push('Hello Empower Educare Admission Desk,');
    if (ctx.courseTitle && ctx.courseTitle !== 'General Admission / Need Counselling') {
      lines.push(`I would like to enquire about admission for: ${ctx.courseTitle}.`);
    } else {
      lines.push('I would like counselling regarding courses and admissions at Empower Educare.');
    }
    if (ctx.learningMode) {
      lines.push(`Preferred Learning Mode: ${ctx.learningMode}`);
    }
    if (ctx.studentName?.trim()) {
      lines.push(`Name: ${ctx.studentName.trim()}`);
    }
    if (ctx.enquiryRef?.trim()) {
      lines.push(`Enquiry Reference ID: ${ctx.enquiryRef.trim()}`);
    }
    if (ctx.note?.trim()) {
      lines.push(`Question: ${ctx.note.trim()}`);
    }
  } else {
    lines.push('Hello Empower Educare Team,');
    if (ctx.subjectCategory) {
      lines.push(`Subject: ${ctx.subjectCategory}`);
    }
    if (ctx.organizationName?.trim()) {
      lines.push(`Institute / Organization: ${ctx.organizationName.trim()}`);
    }
    if (ctx.studentName?.trim()) {
      lines.push(`Name: ${ctx.studentName.trim()}`);
    }
    if (ctx.enquiryRef?.trim()) {
      lines.push(`Enquiry Reference ID: ${ctx.enquiryRef.trim()}`);
    }
    if (ctx.note?.trim()) {
      lines.push(`Message: ${ctx.note.trim()}`);
    }
  }

  return lines.join('\n');
}

/**
 * Constructs a safe https://wa.me/ click-to-chat URL strictly when a verified
 * E.164 WhatsApp number is provided. Returns null if no verified number exists.
 */
export function buildWhatsAppUrl(
  verifiedNumberE164: string | null,
  message: string
): string | null {
  if (!verifiedNumberE164) return null;
  const digitsOnly = verifiedNumberE164.replace(/\D/g, '');
  if (digitsOnly.length < 10 || digitsOnly.length > 15) return null;
  return `https://wa.me/${digitsOnly}?text=${encodeURIComponent(message)}`;
}

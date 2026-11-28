/**
 * EMPOWER EDUCARE — CENTRAL BRAND CONTACT, SOCIAL CHANNELS & OFFICIAL PORTALS
 *
 * Single source of truth for owner-verified Empower Educare India Pvt. Ltd. /
 * IFAP Institute (Tally Academy) contact numbers, Google Reviews link,
 * official social media channels, Android App listing, and web portals.
 */

export const BRAND_CONTACT = {
  brandName: 'Empower Educare',
  instituteLegalName:
    'Empower Educare India Pvt. Ltd. / IFAP Institute (Tally Academy)',
  establishedYear: 2003,
  campusArea: 'Nichibagh, Varanasi, Uttar Pradesh, India',
  primaryWhatsApp: {
    label: 'Primary WhatsApp & Helpline',
    e164: '918081211830',
    display: '+91 80812 11830',
    compactDisplay: '+91 8081211830',
    telHref: 'tel:+918081211830',
    url: 'https://wa.me/918081211830',
  },
  secondaryWhatsApp: {
    label: 'Secondary WhatsApp & Support',
    e164: '918081726401',
    display: '+91 80817 26401',
    compactDisplay: '+91 8081726401',
    telHref: 'tel:+918081726401',
    url: 'https://wa.me/918081726401',
  },
} as const;

export const BRAND_METRICS = {
  googleRating: 4.7,
  googleRatingDisplay: '4.7★',
  establishedLabel: 'Established 2003 · Nichibagh, Varanasi',
  googleBusinessLabel:
    'Empower Educare India Pvt. Ltd. / IFAP Institute, Varanasi',
} as const;

export const BRAND_LINKS = {
  googleReviews:
    'https://www.google.com/search?sca_esv=0a4d36ace9aedeff&si=AMgyJEtREmoPL4P1I5IDCfuA8gybfVI2d5Uj7QMwYCZHKDZ-E0Cjxu4a8iZD5PFTlWOPs2Xgr3JeimxxayeZkDvzeQxC1N0sZXDozBVZMlfViFQsyOEMJUvn8mRonQDJh8hxRJUAZm8l2glXA4tk7BnYKpTYwignD7L5CeftnhYvIxKIUd_lGF0q4-7wm1B5NEQHWzPsrRCdnX8sxrNg8F-GI_-mlhv58A%3D%3D&q=Empower+Educare+India+Pvt.+Ltd.+/+IFAP+Institute+%28Tally+Academy%29+Reviews&sa=X&ved=2ahUKEwjv9OXHheKRAxWs1TgGHc-TO1QQ0bkNegQIHhAE&biw=1490&bih=772&dpr=1.25',
  youtube: 'https://www.youtube.com/@EmpowerEducareIndiaPvtLtd',
  instagram: 'https://www.instagram.com/empower.educare/',
  facebook: 'https://www.facebook.com/EmpowerEducareIndiaPvtLtd/',
  x: 'https://x.com/EMPOWER_EDUCARE',
  pinterest: 'https://in.pinterest.com/empowervns/',
  androidApp:
    'https://play.google.com/store/apps/details?id=co.learnol.gsmor&pli=1',
  officialCoursePortal: 'https://empowereducare.com/course',
  officialMainWebsite: 'https://www.empowereducare.in/',
} as const;

export type SocialChannelId =
  | 'youtube'
  | 'instagram'
  | 'facebook'
  | 'x'
  | 'pinterest'
  | 'google-play'
  | 'google-reviews';

export interface SocialLinkItem {
  readonly id: SocialChannelId;
  readonly label: string;
  readonly shortLabel: string;
  readonly href: string;
  readonly accentHex: string;
}

export const SOCIAL_LINK_ITEMS: readonly SocialLinkItem[] = [
  {
    id: 'youtube',
    label: 'YouTube Channel',
    shortLabel: 'YouTube',
    href: BRAND_LINKS.youtube,
    accentHex: '#FF0000',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    shortLabel: 'Instagram',
    href: BRAND_LINKS.instagram,
    accentHex: '#E4405F',
  },
  {
    id: 'facebook',
    label: 'Facebook Page',
    shortLabel: 'Facebook',
    href: BRAND_LINKS.facebook,
    accentHex: '#1877F2',
  },
  {
    id: 'x',
    label: 'X (Twitter)',
    shortLabel: 'X',
    href: BRAND_LINKS.x,
    accentHex: '#0F172A',
  },
  {
    id: 'pinterest',
    label: 'Pinterest',
    shortLabel: 'Pinterest',
    href: BRAND_LINKS.pinterest,
    accentHex: '#E60023',
  },
  {
    id: 'google-play',
    label: 'Google Play Android App',
    shortLabel: 'Google Play',
    href: BRAND_LINKS.androidApp,
    accentHex: '#34A853',
  },
  {
    id: 'google-reviews',
    label: '4.7★ Google Reviews',
    shortLabel: 'Google Reviews',
    href: BRAND_LINKS.googleReviews,
    accentHex: '#F59E0B',
  },
] as const;

export const OFFICIAL_WEB_PORTALS = [
  {
    id: 'course-portal',
    label: 'Official Course Portal',
    displayUrl: 'empowereducare.com/course',
    href: BRAND_LINKS.officialCoursePortal,
  },
  {
    id: 'main-website',
    label: 'Empower Educare Portal (.in)',
    displayUrl: 'www.empowereducare.in',
    href: BRAND_LINKS.officialMainWebsite,
  },
] as const;

export function buildPrimaryWhatsAppCourseUrl(params: {
  readonly courseName: string;
  readonly learningMode?: string;
}): string {
  const modeSuffix = params.learningMode
    ? ` (Preferred Mode: ${params.learningMode})`
    : '';
  const text = `Namaste Empower Educare Admission Desk, I would like to enquire about "${params.courseName}"${modeSuffix}. Please share complete fee, batch, and enrollment details.`;
  return `${BRAND_CONTACT.primaryWhatsApp.url}?text=${encodeURIComponent(text)}`;
}

export function buildSecondaryWhatsAppSupportUrl(customMessage?: string): string {
  const text =
    customMessage ??
    'Namaste Empower Educare Support Team, I need assistance regarding courses, student services, or Varanasi campus guidance.';
  return `${BRAND_CONTACT.secondaryWhatsApp.url}?text=${encodeURIComponent(text)}`;
}

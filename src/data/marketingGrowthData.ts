/**
 * Empower Educare — Marketing & Growth Domain Models & Seed Data
 *
 * Preserves all existing storefront & course promo codes:
 * - EMPOWER10 (10% off e-Books)
 * - STUDENT50 (Flat ₹50 off e-Books, min order ₹299)
 * - CAREER15 (15% off e-Books bundle, min qty 2)
 * - EMPOWER500 (Flat ₹500 off career course enrollment)
 */

import type { CrmLeadSource } from '../admin/types';

export type MarketingCampaignStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'PLANNED'
  | 'COMPLETED';

export interface MarketingCampaignRecord {
  readonly id: string;
  readonly campaignCode: string;
  readonly name: string;
  readonly channelSource: CrmLeadSource;
  readonly utmSource: string;
  readonly utmMedium: string;
  readonly utmCampaign: string;
  readonly landingPagePath: string;
  readonly status: MarketingCampaignStatus;
  readonly budgetInr: number;
  readonly spentInr: number;
  readonly startDate: string; // YYYY-MM-DD
  readonly endDate: string | null;
  readonly targetAdmissions: number;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type MarketingOfferKind = 'COUPON' | 'SCHOLARSHIP' | 'FESTIVAL_OFFER';
export type MarketingDiscountType = 'PERCENT' | 'FLAT_INR';
export type MarketingEligibilityScope = 'EBOOKS' | 'COURSES' | 'ALL';

export interface MarketingCouponRecord {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly offerKind: MarketingOfferKind;
  readonly discountType: MarketingDiscountType;
  readonly discountValue: number;
  readonly minOrderInr: number;
  readonly minQuantity: number;
  readonly validFrom: string; // YYYY-MM-DD
  readonly validUntil: string; // YYYY-MM-DD
  readonly usageLimit: number | null;
  readonly usedCount: number;
  readonly eligibilityScope: MarketingEligibilityScope;
  readonly eligibleCourseSlugs: readonly string[];
  readonly description: string;
  readonly isActive: boolean;
  readonly isSystemPreserved: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface MarketingCouponRedemptionRecord {
  readonly id: string;
  readonly couponId: string;
  readonly couponCode: string;
  readonly orderOrAdmissionRef: string;
  readonly customerName: string;
  readonly scope: 'EBOOKS' | 'COURSES';
  readonly orderSubtotalInr: number;
  readonly discountInr: number;
  readonly redeemedAt: string;
  readonly sourceChannel: string;
}

export type MarketingReferrerType = 'STUDENT' | 'ALUMNI' | 'PARTNER' | 'STAFF';
export type MarketingReferralStatus = 'ACTIVE' | 'PAUSED';

export interface MarketingReferralRecord {
  readonly id: string;
  readonly referralCode: string;
  readonly referrerName: string;
  readonly referrerType: MarketingReferrerType;
  readonly contactPhone: string;
  readonly commissionRuleLabel: string;
  readonly commissionPerConversionInr: number;
  readonly referredLeadsCount: number;
  readonly convertedAdmissionsCount: number;
  readonly totalEarnedInr: number;
  readonly totalPaidInr: number;
  readonly status: MarketingReferralStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type MarketingReferralPayoutStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PAID'
  | 'REJECTED';

export type MarketingPayoutPaymentMode = 'BANK_TRANSFER' | 'UPI' | 'ADJUSTMENT';

export interface MarketingReferralPayoutRecord {
  readonly id: string;
  readonly payoutRef: string;
  readonly referralId: string;
  readonly referralCode: string;
  readonly referrerName: string;
  readonly amountInr: number;
  readonly conversionsCovered: number;
  readonly status: MarketingReferralPayoutStatus;
  readonly paymentMode: MarketingPayoutPaymentMode;
  readonly paymentReference: string | null;
  readonly notes: string | null;
  readonly requestedAt: string;
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  readonly paidAt: string | null;
}

export const PRESERVED_COUPON_CODES = [
  'EMPOWER10',
  'STUDENT50',
  'CAREER15',
  'EMPOWER500',
] as const;

export const MARKETING_CAMPAIGN_STATUS_LABELS: Record<
  MarketingCampaignStatus,
  string
> = {
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  PLANNED: 'Planned',
  COMPLETED: 'Completed',
};

export const MARKETING_OFFER_KIND_LABELS: Record<MarketingOfferKind, string> = {
  COUPON: 'Promo Coupon',
  SCHOLARSHIP: 'Merit Scholarship',
  FESTIVAL_OFFER: 'Seasonal Offer',
};

export const MARKETING_SCOPE_LABELS: Record<MarketingEligibilityScope, string> = {
  EBOOKS: 'Our e-Books Store',
  COURSES: 'Career Courses & Admissions',
  ALL: 'All Courses & e-Books',
};

export const MARKETING_REFERRER_TYPE_LABELS: Record<
  MarketingReferrerType,
  string
> = {
  STUDENT: 'Current Student',
  ALUMNI: 'Alumni',
  PARTNER: 'Authorized Partner',
  STAFF: 'Faculty / Staff',
};

export const MARKETING_LANDING_PAGE_OPTIONS: readonly {
  readonly path: string;
  readonly label: string;
}[] = [
  { path: '/courses', label: 'Course Catalogue (/courses)' },
  { path: '/admission', label: 'Online Admission Form (/admission)' },
  { path: '/our-books', label: 'Our e-Books Storefront (/our-books)' },
  { path: '/e-learning', label: 'E-Learning & LMS (/e-learning)' },
  { path: '/partners', label: 'Franchisee Partner Program (/partners)' },
  { path: '/contact', label: 'Contact & Counseling Desk (/contact)' },
  { path: '/updates', label: 'Workshops & Updates (/updates)' },
];

export function sanitizeMarketingText(raw: string, maxLen = 300): string {
  return raw
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeUtmToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

export function validateLandingPagePath(rawPath: string): {
  readonly valid: boolean;
  readonly normalizedPath: string;
  readonly error?: string;
} {
  const trimmed = rawPath.trim();
  if (!trimmed) {
    return { valid: true, normalizedPath: '/courses' };
  }
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    /[<>'"\s]/.test(trimmed) ||
    trimmed.toLowerCase().includes('javascript:')
  ) {
    return {
      valid: false,
      normalizedPath: '/courses',
      error:
        'Landing page must be a valid internal route starting with "/" (for example, /courses or /admission).',
    };
  }
  return { valid: true, normalizedPath: trimmed.slice(0, 140) };
}

export function buildUtmTrackingUrl(input: {
  readonly landingPagePath: string;
  readonly utmSource: string;
  readonly utmMedium: string;
  readonly utmCampaign: string;
  readonly origin?: string;
}): string {
  const baseOrigin =
    input.origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://empowereducare.in');
  const safePath = validateLandingPagePath(input.landingPagePath).normalizedPath;
  const params = new URLSearchParams();
  if (input.utmSource.trim()) params.set('utm_source', sanitizeUtmToken(input.utmSource));
  if (input.utmMedium.trim()) params.set('utm_medium', sanitizeUtmToken(input.utmMedium));
  if (input.utmCampaign.trim()) {
    params.set('utm_campaign', sanitizeUtmToken(input.utmCampaign));
  }
  const qs = params.toString();
  return `${baseOrigin}${safePath}${qs ? `?${qs}` : ''}`;
}

export function createSeededMarketingCampaigns(): MarketingCampaignRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'mkt-camp-001',
      campaignCode: 'MKT-2026-01',
      name: 'Varanasi TallyPrime & GST Career Intake',
      channelSource: 'FACEBOOK_ADS',
      utmSource: 'facebook',
      utmMedium: 'paid_social',
      utmCampaign: 'varanasi_tally_gst_2026',
      landingPagePath: '/courses',
      status: 'ACTIVE',
      budgetInr: 18000,
      spentInr: 11200,
      startDate: '2026-03-01',
      endDate: '2026-06-30',
      targetAdmissions: 25,
      notes: 'Targeted at B.Com & commerce graduates within 25 km of Varanasi.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mkt-camp-002',
      campaignCode: 'MKT-2026-02',
      name: 'College Workshop Follow-Up (SMS Varanasi & UG Colleges)',
      channelSource: 'SEMINAR',
      utmSource: 'college_workshop',
      utmMedium: 'offline_qr',
      utmCampaign: 'sms_varanasi_career_drive',
      landingPagePath: '/admission',
      status: 'ACTIVE',
      budgetInr: 12000,
      spentInr: 6800,
      startDate: '2026-02-15',
      endDate: '2026-05-31',
      targetAdmissions: 20,
      notes: 'Workshop registration QR codes linked directly to Online Admission Form.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mkt-camp-003',
      campaignCode: 'MKT-2026-03',
      name: 'Instagram Reels — Practical e-Books & Excel Mastery',
      channelSource: 'INSTAGRAM',
      utmSource: 'instagram',
      utmMedium: 'reels_organic',
      utmCampaign: 'ebooks_excel_career_2026',
      landingPagePath: '/our-books',
      status: 'ACTIVE',
      budgetInr: 8000,
      spentInr: 3400,
      startDate: '2026-03-10',
      endDate: '2026-06-15',
      targetAdmissions: 12,
      notes: 'Promotes EMPOWER10 and CAREER15 e-book bundles with instant reader access.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mkt-camp-004',
      campaignCode: 'MKT-2026-04',
      name: 'WhatsApp Counseling & Career Quiz Drive',
      channelSource: 'WHATSAPP',
      utmSource: 'whatsapp',
      utmMedium: 'broadcast',
      utmCampaign: 'summer_batch_counseling',
      landingPagePath: '/contact',
      status: 'PLANNED',
      budgetInr: 5000,
      spentInr: 0,
      startDate: '2026-05-01',
      endDate: '2026-07-15',
      targetAdmissions: 15,
      notes: 'Broadcast for post-board exam students exploring ADCA & O-Level.',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSeededMarketingCoupons(): MarketingCouponRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'mkt-cpn-empower10',
      code: 'EMPOWER10',
      title: 'Empower e-Books 10% Instant Discount',
      offerKind: 'COUPON',
      discountType: 'PERCENT',
      discountValue: 10,
      minOrderInr: 0,
      minQuantity: 1,
      validFrom: '2026-01-01',
      validUntil: '2027-12-31',
      usageLimit: null,
      usedCount: 14,
      eligibilityScope: 'EBOOKS',
      eligibleCourseSlugs: [],
      description:
        'Preserved storefront code providing 10% instant discount on any Empower Educare e-Book order.',
      isActive: true,
      isSystemPreserved: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mkt-cpn-student50',
      code: 'STUDENT50',
      title: 'Student Support Flat ₹50 Off e-Books',
      offerKind: 'COUPON',
      discountType: 'FLAT_INR',
      discountValue: 50,
      minOrderInr: 299,
      minQuantity: 1,
      validFrom: '2026-01-01',
      validUntil: '2027-12-31',
      usageLimit: 500,
      usedCount: 9,
      eligibilityScope: 'EBOOKS',
      eligibleCourseSlugs: [],
      description:
        'Preserved student code unlocking flat ₹50 off on e-Book orders of ₹299 or more.',
      isActive: true,
      isSystemPreserved: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mkt-cpn-career15',
      code: 'CAREER15',
      title: 'Career e-Book Bundle 15% Off (2+ Books)',
      offerKind: 'COUPON',
      discountType: 'PERCENT',
      discountValue: 15,
      minOrderInr: 0,
      minQuantity: 2,
      validFrom: '2026-01-01',
      validUntil: '2027-12-31',
      usageLimit: null,
      usedCount: 6,
      eligibilityScope: 'EBOOKS',
      eligibleCourseSlugs: [],
      description:
        'Preserved bundle code granting 15% off when ordering 2 or more study manuals together.',
      isActive: true,
      isSystemPreserved: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mkt-cpn-empower500',
      code: 'EMPOWER500',
      title: 'Career Course Admission Grant — Flat ₹500 Off',
      offerKind: 'COUPON',
      discountType: 'FLAT_INR',
      discountValue: 500,
      minOrderInr: 3500,
      minQuantity: 1,
      validFrom: '2026-01-01',
      validUntil: '2027-12-31',
      usageLimit: 200,
      usedCount: 11,
      eligibilityScope: 'COURSES',
      eligibleCourseSlugs: [
        'tallyprime-gst-accounting',
        'adca-diploma',
        'nielit-o-level',
        'advanced-excel-mis-powerbi',
      ],
      description:
        'Preserved admission voucher providing flat ₹500 tuition fee concession on eligible career courses (₹3,500+ fee).',
      isActive: true,
      isSystemPreserved: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mkt-cpn-merit20',
      code: 'MERIT20',
      title: 'Academic Merit Scholarship (20% Tuition Aid)',
      offerKind: 'SCHOLARSHIP',
      discountType: 'PERCENT',
      discountValue: 20,
      minOrderInr: 5000,
      minQuantity: 1,
      validFrom: '2026-03-01',
      validUntil: '2026-12-31',
      usageLimit: 50,
      usedCount: 4,
      eligibilityScope: 'COURSES',
      eligibleCourseSlugs: ['adca-diploma', 'nielit-o-level', 'pgdca-computer-applications'],
      description:
        'Merit-based scholarship concession for students scoring 80%+ in 12th/Graduation or Empower Career Aptitude Test.',
      isActive: true,
      isSystemPreserved: false,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSeededCouponRedemptions(): MarketingCouponRedemptionRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'mkt-red-001',
      couponId: 'mkt-cpn-empower500',
      couponCode: 'EMPOWER500',
      orderOrAdmissionRef: 'ADM-2026-0109',
      customerName: 'Neha Singh',
      scope: 'COURSES',
      orderSubtotalInr: 12000,
      discountInr: 500,
      redeemedAt: now,
      sourceChannel: 'Admission Desk',
    },
    {
      id: 'mkt-red-002',
      couponId: 'mkt-cpn-empower10',
      couponCode: 'EMPOWER10',
      orderOrAdmissionRef: 'EE-BK-2026-0098',
      customerName: 'Vivek Gupta',
      scope: 'EBOOKS',
      orderSubtotalInr: 598,
      discountInr: 60,
      redeemedAt: now,
      sourceChannel: 'Our e-Books Store',
    },
  ];
}

export function createSeededMarketingReferrals(): MarketingReferralRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'mkt-ref-001',
      referralCode: 'REF-EMP-101',
      referrerName: 'Ananya Verma (Alumni — TallyPrime Batch)',
      referrerType: 'ALUMNI',
      contactPhone: '+91 98390 45112',
      commissionRuleLabel: '₹400 per confirmed career admission (approval-based)',
      commissionPerConversionInr: 400,
      referredLeadsCount: 7,
      convertedAdmissionsCount: 4,
      totalEarnedInr: 1600,
      totalPaidInr: 800,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mkt-ref-002',
      referralCode: 'REF-EMP-102',
      referrerName: 'Kashi Skill Hub (Authorized Partner)',
      referrerType: 'PARTNER',
      contactPhone: '+91 94158 77320',
      commissionRuleLabel: '₹500 per verified center referral admission',
      commissionPerConversionInr: 500,
      referredLeadsCount: 11,
      convertedAdmissionsCount: 5,
      totalEarnedInr: 2500,
      totalPaidInr: 1500,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mkt-ref-003',
      referralCode: 'REF-EMP-103',
      referrerName: 'Saurabh Tiwari (Current ADCA Student)',
      referrerType: 'STUDENT',
      contactPhone: '+91 96950 11842',
      commissionRuleLabel: '₹300 fee credit / payout per confirmed admission',
      commissionPerConversionInr: 300,
      referredLeadsCount: 4,
      convertedAdmissionsCount: 2,
      totalEarnedInr: 600,
      totalPaidInr: 0,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSeededReferralPayouts(): MarketingReferralPayoutRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'mkt-rpay-001',
      payoutRef: 'REF-PAY-001',
      referralId: 'mkt-ref-001',
      referralCode: 'REF-EMP-101',
      referrerName: 'Ananya Verma (Alumni — TallyPrime Batch)',
      amountInr: 800,
      conversionsCovered: 2,
      status: 'PAID',
      paymentMode: 'UPI',
      paymentReference: 'UPI-REF-881204',
      notes: 'Settled for first 2 verified admissions',
      requestedAt: now,
      reviewedBy: 'Ashish Verma (Preview Owner)',
      reviewedAt: now,
      paidAt: now,
    },
    {
      id: 'mkt-rpay-002',
      payoutRef: 'REF-PAY-002',
      referralId: 'mkt-ref-002',
      referralCode: 'REF-EMP-102',
      referrerName: 'Kashi Skill Hub (Authorized Partner)',
      amountInr: 1000,
      conversionsCovered: 2,
      status: 'PENDING_APPROVAL',
      paymentMode: 'BANK_TRANSFER',
      paymentReference: null,
      notes: 'Pending verification of batch enrollment receipts',
      requestedAt: now,
      reviewedBy: null,
      reviewedAt: null,
      paidAt: null,
    },
  ];
}

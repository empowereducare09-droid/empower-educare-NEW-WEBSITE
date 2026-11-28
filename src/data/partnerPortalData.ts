/**
 * EMPOWER EDUCARE — PARTNER PORTAL DOMAIN TYPES, PERMISSION POLICY & SEED DATA
 *
 * Enforces strict partner-scoped boundaries and operational lifecycle states
 * (PENDING_APPROVAL, APPROVED, ACTIVE, SUSPENDED, EXPIRED) without inventing
 * commercial pricing tiers or revenue-share claims.
 */

export type PartnerAccountStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'EXPIRED';

export type PartnerOrderStatus =
  | 'SUBMITTED'
  | 'PROCESSING'
  | 'DISPATCHED'
  | 'COMPLETED'
  | 'CANCELLED';

export type PartnerOrderItemType =
  | 'PRINTED_BOOKS'
  | 'WHITELABEL_DIGITAL_KIT'
  | 'COURSE_MATERIAL_BUNDLE';

export type PartnerSupportCategory =
  | 'AGREEMENT_RENEWAL'
  | 'STUDY_MATERIALS_DISPATCH'
  | 'WHITELABEL_BRANDING'
  | 'BATCH_EXAM_COORDINATION'
  | 'TECHNICAL_PORTAL'
  | 'REACTIVATION_REQUEST';

export type PartnerSupportStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED';

export type PartnerResourceCategory =
  | 'ONBOARDING_SOP'
  | 'ACADEMIC_DELIVERY'
  | 'BRANDING_KIT'
  | 'EXAM_GUIDELINES';

export interface PartnerBrandingConfig {
  readonly displayInstituteName: string;
  readonly territoryLine: string;
  readonly centerSupportPhone: string;
  readonly websiteOrContactLine: string;
  readonly accentHex: string;
  readonly logoUrl: string | null;
  readonly coBrandFooterStamp: string;
  readonly updatedAt: string;
}

export interface PartnerAgreementRecord {
  readonly agreementNumber: string | null;
  readonly agreementType: string;
  readonly effectiveFrom: string | null;
  readonly validUntil: string | null;
  readonly whiteLabelEntitled: boolean;
  readonly authorizedTerritory: string;
  readonly statusReason: string | null;
  readonly lastReviewedAt: string;
}

export interface PartnerAccountRecord {
  readonly id: string;
  readonly partnerCode: string;
  readonly centerName: string;
  readonly directorName: string;
  readonly registeredEmail: string;
  readonly contactPhone: string;
  readonly city: string;
  readonly state: string;
  readonly addressLine: string;
  readonly joinedYear: number;
  readonly status: PartnerAccountStatus;
  readonly applicationSubmittedAt: string;
  readonly agreement: PartnerAgreementRecord;
  readonly branding: PartnerBrandingConfig;
  readonly authorizedCourseSlugs: readonly string[];
}

export interface PartnerOrderLineItem {
  readonly itemCode: string;
  readonly title: string;
  readonly itemType: PartnerOrderItemType;
  readonly quantity: number;
}

export interface PartnerOrderRecord {
  readonly id: string;
  readonly orderNumber: string;
  readonly partnerId: string;
  readonly partnerCode: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly status: PartnerOrderStatus;
  readonly items: readonly PartnerOrderLineItem[];
  readonly dispatchAddress: string;
  readonly dispatchReference: string | null;
  readonly billingNote: string;
  readonly partnerNotes: string | null;
}

export interface PartnerSupportMessage {
  readonly id: string;
  readonly senderRole: 'PARTNER' | 'PARTNER_DESK';
  readonly senderName: string;
  readonly message: string;
  readonly createdAt: string;
}

export interface PartnerSupportTicketRecord {
  readonly id: string;
  readonly ticketNumber: string;
  readonly partnerId: string;
  readonly partnerCode: string;
  readonly category: PartnerSupportCategory;
  readonly subject: string;
  readonly status: PartnerSupportStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly messages: readonly PartnerSupportMessage[];
}

export interface PartnerAuthorizedResource {
  readonly id: string;
  readonly resourceCode: string;
  readonly title: string;
  readonly category: PartnerResourceCategory;
  readonly formatLabel: string;
  readonly version: string;
  readonly updatedDate: string;
  readonly summary: string;
  readonly requiredStatuses: readonly PartnerAccountStatus[];
  readonly requiresWhiteLabelEntitlement: boolean;
  readonly documentSections: ReadonlyArray<{
    readonly heading: string;
    readonly lines: readonly string[];
  }>;
}

export interface PartnerCapabilities {
  readonly canViewProfileAndStatus: boolean;
  readonly canViewCourseCatalogue: boolean;
  readonly canAccessOnboardingResources: boolean;
  readonly canAccessOperationalResources: boolean;
  readonly canEditBranding: boolean;
  readonly canAccessWhiteLabelDocx: boolean;
  readonly canPlaceMaterialOrders: boolean;
  readonly canViewHistoricalOrders: boolean;
  readonly canCreateSupportRequests: boolean;
  readonly canPerformAdminMutations: false;
  readonly restrictionSummary: string | null;
}

export const PARTNER_ALLOWED_ACCENT_HEXES: readonly string[] = [
  '#174A85',
  '#0B1F3A',
  '#EA580C',
  '#0F766E',
  '#1D4ED8',
  '#334155',
];

export const PARTNER_STATUS_META: Record<
  PartnerAccountStatus,
  {
    readonly label: string;
    readonly shortLabel: string;
    readonly toneClass: string;
    readonly bannerBgClass: string;
    readonly bannerBorderClass: string;
    readonly description: string;
  }
> = {
  PENDING_APPROVAL: {
    label: 'Application Under Verification',
    shortLabel: 'Pending Approval',
    toneClass: 'text-amber-800',
    bannerBgClass: 'bg-amber-50',
    bannerBorderClass: 'border-amber-200',
    description:
      'Your partner registration has been received by the Empower Educare Varanasi Partner Desk. Operational study kits, white-label branding, and material orders unlock once your center agreement is approved and activated.',
  },
  APPROVED: {
    label: 'Approved — Onboarding In Progress',
    shortLabel: 'Approved (Onboarding)',
    toneClass: 'text-[#174A85]',
    bannerBgClass: 'bg-[#F0F7FF]',
    bannerBorderClass: 'border-[#BFDBFE]',
    description:
      'Your partner application is approved. You can review onboarding handbooks, prepare your center co-branding profile, and submit onboarding queries while final activation is completed.',
  },
  ACTIVE: {
    label: 'Active Authorized Partner',
    shortLabel: 'Active',
    toneClass: 'text-emerald-800',
    bannerBgClass: 'bg-emerald-50',
    bannerBorderClass: 'border-emerald-200',
    description:
      'Your study center is active under a valid Empower Educare authorization agreement with full partner-scoped access to resources, study-material requisitions, and co-branding controls.',
  },
  SUSPENDED: {
    label: 'Account Suspended — Restricted Access',
    shortLabel: 'Suspended',
    toneClass: 'text-red-800',
    bannerBgClass: 'bg-red-50',
    bannerBorderClass: 'border-red-200',
    description:
      'Operational resource access, white-label customization, and new material requisitions are paused while your center account is under administrative hold. Historical records remain viewable and you may raise a reactivation request.',
  },
  EXPIRED: {
    label: 'Agreement Expired — Renewal Required',
    shortLabel: 'Expired',
    toneClass: 'text-orange-900',
    bannerBgClass: 'bg-orange-50',
    bannerBorderClass: 'border-orange-200',
    description:
      'Your partner authorization agreement term has ended. Historical orders and profile records remain viewable in read-only mode; submit a renewal request to restore active partner privileges.',
  },
};

export function evaluatePartnerCapabilities(
  account: Pick<PartnerAccountRecord, 'status' | 'agreement'>
): PartnerCapabilities {
  const { status, agreement } = account;

  if (status === 'ACTIVE') {
    return {
      canViewProfileAndStatus: true,
      canViewCourseCatalogue: true,
      canAccessOnboardingResources: true,
      canAccessOperationalResources: true,
      canEditBranding: true,
      canAccessWhiteLabelDocx: agreement.whiteLabelEntitled,
      canPlaceMaterialOrders: true,
      canViewHistoricalOrders: true,
      canCreateSupportRequests: true,
      canPerformAdminMutations: false,
      restrictionSummary: agreement.whiteLabelEntitled
        ? null
        : 'White-label editable .docx templates are not enabled on your current center agreement. Contact the Partner Desk to enable white-label entitlement.',
    };
  }

  if (status === 'APPROVED') {
    return {
      canViewProfileAndStatus: true,
      canViewCourseCatalogue: true,
      canAccessOnboardingResources: true,
      canAccessOperationalResources: false,
      canEditBranding: true,
      canAccessWhiteLabelDocx: false,
      canPlaceMaterialOrders: false,
      canViewHistoricalOrders: true,
      canCreateSupportRequests: true,
      canPerformAdminMutations: false,
      restrictionSummary:
        'Center onboarding is in progress. Operational exam kits, white-label .docx templates, and new material requisitions unlock once status moves to Active.',
    };
  }

  if (status === 'PENDING_APPROVAL') {
    return {
      canViewProfileAndStatus: true,
      canViewCourseCatalogue: true,
      canAccessOnboardingResources: false,
      canAccessOperationalResources: false,
      canEditBranding: false,
      canAccessWhiteLabelDocx: false,
      canPlaceMaterialOrders: false,
      canViewHistoricalOrders: false,
      canCreateSupportRequests: true,
      canPerformAdminMutations: false,
      restrictionSummary:
        'Application is awaiting verification by Empower Educare administration. Resources, branding controls, and requisitions remain locked until approved.',
    };
  }

  if (status === 'SUSPENDED') {
    return {
      canViewProfileAndStatus: true,
      canViewCourseCatalogue: true,
      canAccessOnboardingResources: false,
      canAccessOperationalResources: false,
      canEditBranding: false,
      canAccessWhiteLabelDocx: false,
      canPlaceMaterialOrders: false,
      canViewHistoricalOrders: true,
      canCreateSupportRequests: true,
      canPerformAdminMutations: false,
      restrictionSummary:
        agreement.statusReason ??
        'Center access is temporarily suspended. Submit a Reactivation Request via Support & Requests.',
    };
  }

  // EXPIRED
  return {
    canViewProfileAndStatus: true,
    canViewCourseCatalogue: true,
    canAccessOnboardingResources: false,
    canAccessOperationalResources: false,
    canEditBranding: false,
    canAccessWhiteLabelDocx: false,
    canPlaceMaterialOrders: false,
    canViewHistoricalOrders: true,
    canCreateSupportRequests: true,
    canPerformAdminMutations: false,
    restrictionSummary:
      agreement.statusReason ??
      'Authorization agreement has expired. Submit an Agreement Renewal request to reactivate study-material orders and white-label tools.',
  };
}

export function validateSafeHttpsLogoUrl(rawUrl: string | null | undefined): {
  readonly valid: boolean;
  readonly normalizedUrl: string | null;
  readonly error?: string;
} {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: null };
  }
  if (trimmed.length > 500) {
    return { valid: false, normalizedUrl: null, error: 'Logo URL must be under 500 characters.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalizedUrl: null,
        error: 'Center logo URL must use secure https:// protocol.',
      };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalizedUrl: null,
      error: 'Enter a valid https:// logo URL or leave blank to use your monogram seal.',
    };
  }
}

export function sanitizePartnerText(value: string, maxLen: number): string {
  return value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export const PARTNER_AUTHORIZED_RESOURCES: readonly PartnerAuthorizedResource[] = [
  {
    id: 'res-onboarding-handbook',
    resourceCode: 'EE-SOP-01',
    title: 'Authorized Study Center Onboarding & Academic SOP Handbook',
    category: 'ONBOARDING_SOP',
    formatLabel: 'Structured Handbook (PDF Print)',
    version: 'Rev 2026.2',
    updatedDate: '2026-04-12',
    summary:
      'Step-by-step center setup checklist, admission documentation rules (zero government ID storage), and central student registration workflow.',
    requiredStatuses: ['APPROVED', 'ACTIVE'],
    requiresWhiteLabelEntitlement: false,
    documentSections: [
      {
        heading: '1. Center Setup & Academic Standards',
        lines: [
          'Maintain dedicated practical computer stations with TallyPrime, MS Office, and GST practice workbooks.',
          'Display official Empower Educare Authorized Center affiliation notice cleanly at reception.',
          'Follow standardized course durations and module structures across all 20 official courses.',
        ],
      },
      {
        heading: '2. Student Registration & Privacy Compliance',
        lines: [
          'Collect only academic enrollment details required for registration and certificate issuance.',
          'Strictly prohibit collecting or uploading sensitive government ID numbers inside center portals.',
          'Ensure every learner receives transparent fee breakdowns separating Online Course Fees and Optional Classroom Lab Fees.',
        ],
      },
    ],
  },
  {
    id: 'res-branding-guidelines',
    resourceCode: 'EE-BRD-02',
    title: 'Co-Branding, Signage & Institutional Identity Guidelines',
    category: 'BRANDING_KIT',
    formatLabel: 'Brand Kit Guide (PDF Print)',
    version: 'Rev 2026.1',
    updatedDate: '2026-03-18',
    summary:
      'Approved co-branding lockup rules, ISO 9001:2015 / IAF / MCA / MSME institutional disclosures, and prohibited third-party badge restrictions.',
    requiredStatuses: ['APPROVED', 'ACTIVE'],
    requiresWhiteLabelEntitlement: false,
    documentSections: [
      {
        heading: '1. Approved Institutional Affiliations',
        lines: [
          'Authorized centers may reference Empower Educare India Pvt. Ltd. (Since 2003) along with ISO 9001:2015, IAF, MCA, and MSME credentials.',
          'Do not add unverified third-party government scheme logos or unapproved claims to center brochures.',
        ],
      },
      {
        heading: '2. Co-Branded Material Attribution',
        lines: [
          'Every co-branded study manual must carry your registered Center Name and Partner Code clearly in the document header/footer.',
          'Commercial terms and student fee receipts are issued exclusively as per official institutional invoices.',
        ],
      },
    ],
  },
  {
    id: 'res-exam-proctoring',
    resourceCode: 'EE-EXM-03',
    title: 'Practical Assessment, Examination & Certificate Dispatch Protocol',
    category: 'EXAM_GUIDELINES',
    formatLabel: 'Exam Manual (PDF Print)',
    version: 'Rev 2026.3',
    updatedDate: '2026-05-05',
    summary:
      'Guidelines for sequential module completion verification, practical TallyPrime/Excel lab assessments, and central QR-verifiable certificate requests.',
    requiredStatuses: ['ACTIVE'],
    requiresWhiteLabelEntitlement: false,
    documentSections: [
      {
        heading: '1. Eligibility & Module Progression',
        lines: [
          'Students must complete required practical assignments and module assessments prior to final evaluation.',
          'Submit verified attendance and practical grading sheets through the Varanasi Academic Office.',
        ],
      },
      {
        heading: '2. Central Certificate Issuance & Verification',
        lines: [
          'All official certificates and marksheets are issued centrally with QR verification links at /verify.',
          'Partners may verify any learner certificate online without exposing private learner contact information.',
        ],
      },
    ],
  },
  {
    id: 'res-whitelabel-pack-spec',
    resourceCode: 'EE-WL-04',
    title: 'White-Label .DOCX Study Material Customization & Print Guide',
    category: 'ACADEMIC_DELIVERY',
    formatLabel: 'White-Label SOP (Entitled Partners)',
    version: 'Rev 2026.2',
    updatedDate: '2026-05-20',
    summary:
      'Instructions for applying your authorized center cover page, header stamp, and print pagination to Ashish Verma’s white-label .docx study manuals.',
    requiredStatuses: ['ACTIVE'],
    requiresWhiteLabelEntitlement: true,
    documentSections: [
      {
        heading: '1. Authorized White-Label Usage Scope',
        lines: [
          'Editable .docx study manual templates are licensed strictly for enrolled learners at your authorized center.',
          'Redistribution, public file hosting, or resale outside your licensed territory is prohibited.',
        ],
      },
      {
        heading: '2. Cover & Footer Customization',
        lines: [
          'Insert your center name, Partner Code, and city helpline inside the designated cover header block.',
          'Retain syllabus revision numbers so students always align with current GST, TallyPrime, and Excel standards.',
        ],
      },
    ],
  },
];

export function createSeededPartnerAccounts(): PartnerAccountRecord[] {
  return [
    {
      id: 'ptr-acct-vns-01',
      partnerCode: 'EE-PTR-VNS-01',
      centerName: 'Kashi Skill Academy',
      directorName: 'Rajesh Kumar Pandey',
      registeredEmail: 'director@kashiskills.in',
      contactPhone: '+91 98390 44120',
      city: 'Varanasi',
      state: 'Uttar Pradesh',
      addressLine: '2nd Floor, Sigra Commercial Complex, Varanasi - 221010',
      joinedYear: 2019,
      status: 'ACTIVE',
      applicationSubmittedAt: '2019-06-14T09:30:00.000Z',
      agreement: {
        agreementNumber: 'EE-AGR-2025-VNS-01',
        agreementType: 'Authorized Training & White-Label Partner',
        effectiveFrom: '2025-04-01',
        validUntil: '2027-03-31',
        whiteLabelEntitled: true,
        authorizedTerritory: 'Varanasi Urban (Sigra Zone), Uttar Pradesh',
        statusReason: null,
        lastReviewedAt: '2026-04-05T10:00:00.000Z',
      },
      branding: {
        displayInstituteName: 'Kashi Skill Academy',
        territoryLine: 'Authorized Empower Educare Study Center · Sigra, Varanasi',
        centerSupportPhone: '+91 98390 44120',
        websiteOrContactLine: 'kashiskills.in · Sigra Campus Desk',
        accentHex: '#174A85',
        logoUrl: null,
        coBrandFooterStamp:
          'Delivered by Kashi Skill Academy (EE-PTR-VNS-01) · Academic Partner of Empower Educare (Since 2003)',
        updatedAt: '2026-05-10T08:15:00.000Z',
      },
      authorizedCourseSlugs: [
        'cae-certified-accounting-executive',
        'adfa-advance-diploma-in-financial-accounting',
        'tallyprime-gst-expert',
        'advance-excel-mis-reporting',
        'ccc-course-on-computer-concepts',
        'dca-diploma-in-computer-applications',
      ],
    },
    {
      id: 'ptr-acct-gkp-02',
      partnerCode: 'EE-PTR-GKP-02',
      centerName: 'Purvanchal Commerce & IT Institute',
      directorName: 'Sunita Srivastava',
      registeredEmail: 'coordinator@purvanchalit.in',
      contactPhone: '+91 94152 66219',
      city: 'Gorakhpur',
      state: 'Uttar Pradesh',
      addressLine: 'Near Golghar Crossing, Civil Lines, Gorakhpur - 273001',
      joinedYear: 2026,
      status: 'APPROVED',
      applicationSubmittedAt: '2026-04-18T11:20:00.000Z',
      agreement: {
        agreementNumber: 'EE-AGR-2026-GKP-02',
        agreementType: 'Authorized Study Center (Onboarding)',
        effectiveFrom: '2026-06-01',
        validUntil: '2027-05-31',
        whiteLabelEntitled: false,
        authorizedTerritory: 'Gorakhpur Civil Lines, Uttar Pradesh',
        statusReason:
          'Agreement approved; complete center signage check and onboarding orientation to activate live requisitions.',
        lastReviewedAt: '2026-05-18T12:00:00.000Z',
      },
      branding: {
        displayInstituteName: 'Purvanchal Commerce & IT Institute',
        territoryLine: 'Approved Empower Educare Center · Civil Lines, Gorakhpur',
        centerSupportPhone: '+91 94152 66219',
        websiteOrContactLine: 'Gorakhpur Admissions & Computer Lab',
        accentHex: '#0F766E',
        logoUrl: null,
        coBrandFooterStamp:
          'Purvanchal Commerce & IT Institute (EE-PTR-GKP-02) · Empower Educare Academic Network',
        updatedAt: '2026-05-19T09:00:00.000Z',
      },
      authorizedCourseSlugs: [
        'cae-certified-accounting-executive',
        'tallyprime-gst-expert',
        'ccc-course-on-computer-concepts',
        'dca-diploma-in-computer-applications',
      ],
    },
    {
      id: 'ptr-acct-pry-03',
      partnerCode: 'EE-PTR-PRY-03',
      centerName: 'Prayag Career Point',
      directorName: 'Amitabh Tiwari',
      registeredEmail: 'office@prayagcareerpoint.in',
      contactPhone: '+91 97951 88304',
      city: 'Prayagraj',
      state: 'Uttar Pradesh',
      addressLine: '14-B Mahatma Gandhi Marg, Civil Lines, Prayagraj - 211001',
      joinedYear: 2022,
      status: 'EXPIRED',
      applicationSubmittedAt: '2022-03-10T10:00:00.000Z',
      agreement: {
        agreementNumber: 'EE-AGR-2024-PRY-03',
        agreementType: 'Authorized Study Center',
        effectiveFrom: '2024-04-01',
        validUntil: '2026-03-31',
        whiteLabelEntitled: true,
        authorizedTerritory: 'Prayagraj Civil Lines, Uttar Pradesh',
        statusReason:
          'Annual authorization term ended on 31 Mar 2026. Submit an Agreement Renewal request to restore active access.',
        lastReviewedAt: '2026-04-02T09:00:00.000Z',
      },
      branding: {
        displayInstituteName: 'Prayag Career Point',
        territoryLine: 'Prayagraj Center · Renewal Pending',
        centerSupportPhone: '+91 97951 88304',
        websiteOrContactLine: 'Civil Lines, Prayagraj',
        accentHex: '#0B1F3A',
        logoUrl: null,
        coBrandFooterStamp: 'Prayag Career Point (EE-PTR-PRY-03) · Agreement Renewal Due',
        updatedAt: '2025-11-12T10:30:00.000Z',
      },
      authorizedCourseSlugs: [
        'tallyprime-gst-expert',
        'advance-excel-mis-reporting',
        'ccc-course-on-computer-concepts',
      ],
    },
    {
      id: 'ptr-acct-lko-04',
      partnerCode: 'EE-PTR-LKO-04',
      centerName: 'Awadh Vocational Hub',
      directorName: 'Pradeep Verma',
      registeredEmail: 'admin@awadhvocational.in',
      contactPhone: '+91 99180 51204',
      city: 'Lucknow',
      state: 'Uttar Pradesh',
      addressLine: 'Aliganj Sector-C, Lucknow - 226024',
      joinedYear: 2023,
      status: 'SUSPENDED',
      applicationSubmittedAt: '2023-07-04T09:15:00.000Z',
      agreement: {
        agreementNumber: 'EE-AGR-2025-LKO-04',
        agreementType: 'Authorized Study Center',
        effectiveFrom: '2025-07-01',
        validUntil: '2026-06-30',
        whiteLabelEntitled: false,
        authorizedTerritory: 'Lucknow Aliganj, Uttar Pradesh',
        statusReason:
          'Temporarily paused pending annual practical lab inspection and updated batch attendance register submission.',
        lastReviewedAt: '2026-05-01T14:00:00.000Z',
      },
      branding: {
        displayInstituteName: 'Awadh Vocational Hub',
        territoryLine: 'Lucknow Aliganj Center',
        centerSupportPhone: '+91 99180 51204',
        websiteOrContactLine: 'Aliganj Sector-C, Lucknow',
        accentHex: '#334155',
        logoUrl: null,
        coBrandFooterStamp: 'Awadh Vocational Hub (EE-PTR-LKO-04)',
        updatedAt: '2026-02-01T11:00:00.000Z',
      },
      authorizedCourseSlugs: ['tallyprime-gst-expert', 'dca-diploma-in-computer-applications'],
    },
    {
      id: 'ptr-acct-app-05',
      partnerCode: 'EE-PTR-APP-05',
      centerName: 'Mirzapur Digital Learning Center',
      directorName: 'Anurag Mishra',
      registeredEmail: 'anurag@mirzapurdlc.in',
      contactPhone: '+91 96164 29018',
      city: 'Mirzapur',
      state: 'Uttar Pradesh',
      addressLine: 'Station Road, Near Bus Stand, Mirzapur - 231001',
      joinedYear: 2026,
      status: 'PENDING_APPROVAL',
      applicationSubmittedAt: '2026-05-22T07:45:00.000Z',
      agreement: {
        agreementNumber: null,
        agreementType: 'New Center Application (Under Verification)',
        effectiveFrom: null,
        validUntil: null,
        whiteLabelEntitled: false,
        authorizedTerritory: 'Mirzapur Sadar, Uttar Pradesh',
        statusReason:
          'Application received. Facility details and territory verification are currently being reviewed by Empower Educare Varanasi.',
        lastReviewedAt: '2026-05-23T10:30:00.000Z',
      },
      branding: {
        displayInstituteName: 'Mirzapur Digital Learning Center',
        territoryLine: 'Mirzapur, Uttar Pradesh (Application Pending)',
        centerSupportPhone: '+91 96164 29018',
        websiteOrContactLine: 'Station Road, Mirzapur',
        accentHex: '#174A85',
        logoUrl: null,
        coBrandFooterStamp: 'Mirzapur Digital Learning Center (Pending Activation)',
        updatedAt: '2026-05-22T07:45:00.000Z',
      },
      authorizedCourseSlugs: [],
    },
  ];
}

export function createSeededPartnerOrders(): PartnerOrderRecord[] {
  return [
    {
      id: 'ptr-ord-101',
      orderNumber: 'EE-PORD-2026-0101',
      partnerId: 'ptr-acct-vns-01',
      partnerCode: 'EE-PTR-VNS-01',
      createdAt: '2026-04-08T09:20:00.000Z',
      updatedAt: '2026-04-11T15:00:00.000Z',
      status: 'COMPLETED',
      items: [
        {
          itemCode: 'BOOK-TP-ULT',
          title: 'TallyPrime Ultimate Vol 1 & 2 (Printed Study Set)',
          itemType: 'PRINTED_BOOKS',
          quantity: 25,
        },
        {
          itemCode: 'BOOK-GST-EXP',
          title: 'Taxation Expert with TallyPrime',
          itemType: 'PRINTED_BOOKS',
          quantity: 25,
        },
      ],
      dispatchAddress: '2nd Floor, Sigra Commercial Complex, Varanasi - 221010',
      dispatchReference: 'VNS-LOCAL-2026-0411',
      billingNote: 'Billed via official Empower Educare institutional invoice #INV-PTR-2026-044.',
      partnerNotes: 'For April morning CAE & TallyPrime batch.',
    },
    {
      id: 'ptr-ord-102',
      orderNumber: 'EE-PORD-2026-0102',
      partnerId: 'ptr-acct-vns-01',
      partnerCode: 'EE-PTR-VNS-01',
      createdAt: '2026-05-14T11:05:00.000Z',
      updatedAt: '2026-05-16T10:40:00.000Z',
      status: 'DISPATCHED',
      items: [
        {
          itemCode: 'WL-EXCEL-KIT',
          title: 'Excel Expert / Advance Excel — Co-Branded White-Label Pack',
          itemType: 'WHITELABEL_DIGITAL_KIT',
          quantity: 1,
        },
        {
          itemCode: 'BOOK-CCC',
          title: 'Course on Computer Concepts (CCC) Printed Manual',
          itemType: 'PRINTED_BOOKS',
          quantity: 15,
        },
      ],
      dispatchAddress: '2nd Floor, Sigra Commercial Complex, Varanasi - 221010',
      dispatchReference: 'DTDC-UP-882410',
      billingNote: 'Proforma confirmed by Varanasi Publications Desk.',
      partnerNotes: 'Include updated May 2026 Excel formula sheet.',
    },
    {
      id: 'ptr-ord-103',
      orderNumber: 'EE-PORD-2025-0089',
      partnerId: 'ptr-acct-pry-03',
      partnerCode: 'EE-PTR-PRY-03',
      createdAt: '2025-10-12T08:30:00.000Z',
      updatedAt: '2025-10-16T14:20:00.000Z',
      status: 'COMPLETED',
      items: [
        {
          itemCode: 'BUNDLE-TALLY-CCC',
          title: 'TallyPrime Essential + Basics of Computer Batch Bundle',
          itemType: 'COURSE_MATERIAL_BUNDLE',
          quantity: 20,
        },
      ],
      dispatchAddress: '14-B Mahatma Gandhi Marg, Civil Lines, Prayagraj - 211001',
      dispatchReference: 'BLUEDART-PRY-54012',
      billingNote: 'Settled under official invoice #INV-PTR-2025-119.',
      partnerNotes: 'Delivered prior to November batch commencement.',
    },
  ];
}

export function createSeededPartnerSupportTickets(): PartnerSupportTicketRecord[] {
  return [
    {
      id: 'ptr-tkt-201',
      ticketNumber: 'EE-PSUP-2026-0201',
      partnerId: 'ptr-acct-vns-01',
      partnerCode: 'EE-PTR-VNS-01',
      category: 'WHITELABEL_BRANDING',
      subject: 'Co-branded cover verification for May 2026 TallyPrime batch',
      status: 'RESOLVED',
      createdAt: '2026-05-04T09:00:00.000Z',
      updatedAt: '2026-05-05T13:20:00.000Z',
      messages: [
        {
          id: 'msg-201-1',
          senderRole: 'PARTNER',
          senderName: 'Rajesh Kumar Pandey',
          message:
            'We updated our Sigra center helpline in the branding workspace. Please confirm our co-branded TallyPrime Ultimate header is approved for print.',
          createdAt: '2026-05-04T09:00:00.000Z',
        },
        {
          id: 'msg-201-2',
          senderRole: 'PARTNER_DESK',
          senderName: 'Empower Educare Partner Desk',
          message:
            'Verified and approved. Your updated center footer stamp and Partner Code EE-PTR-VNS-01 comply with Empower Educare institutional guidelines.',
          createdAt: '2026-05-05T13:20:00.000Z',
        },
      ],
    },
    {
      id: 'ptr-tkt-202',
      ticketNumber: 'EE-PSUP-2026-0202',
      partnerId: 'ptr-acct-pry-03',
      partnerCode: 'EE-PTR-PRY-03',
      category: 'AGREEMENT_RENEWAL',
      subject: 'Request for 2026–2027 Authorized Center Agreement Renewal',
      status: 'IN_REVIEW',
      createdAt: '2026-04-06T10:15:00.000Z',
      updatedAt: '2026-04-07T16:10:00.000Z',
      messages: [
        {
          id: 'msg-202-1',
          senderRole: 'PARTNER',
          senderName: 'Amitabh Tiwari',
          message:
            'Kindly share the renewal confirmation steps for Prayag Career Point (EE-PTR-PRY-03) for the 2026–2027 academic session.',
          createdAt: '2026-04-06T10:15:00.000Z',
        },
        {
          id: 'msg-202-2',
          senderRole: 'PARTNER_DESK',
          senderName: 'Empower Educare Partner Desk',
          message:
            'Your renewal request is logged. Our Varanasi coordinator will verify your active lab roster and confirm agreement extension shortly.',
          createdAt: '2026-04-07T16:10:00.000Z',
        },
      ],
    },
  ];
}

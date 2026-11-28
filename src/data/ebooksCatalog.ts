import { validateCourseBannerImageUrl } from '../utils/courseMedia';

export type EbookCategory =
  | 'TallyPrime & Taxation'
  | 'Office & Excel'
  | 'Computer & Digital'
  | 'Career, English & Management';

export type EbookCoverTheme =
  | 'tally_taxation'
  | 'excel_office'
  | 'computer_digital'
  | 'career_management';

export interface EbookProtectedChapter {
  readonly chapterNumber: number;
  readonly title: string;
  readonly summary: string;
  readonly paragraphs: readonly string[];
  readonly keyTakeaway: string;
}

export interface PartnerDocxTemplateMeta {
  readonly fileName: string;
  readonly updatedAt: string;
  readonly updatedByPartnerCode: string;
  readonly notes: string | null;
}

export interface InternalEbookRecord {
  readonly id: string;
  readonly slug: string;
  readonly number: string;
  readonly title: string;
  readonly subtitle: string;
  readonly author: string;
  readonly category: EbookCategory;
  readonly coverTheme: EbookCoverTheme;
  readonly coverImageUrl: string | null;
  readonly edition: string;
  readonly isbn: string;
  readonly pages: number;
  readonly language: string;
  readonly mrpInr: number;
  readonly offerPriceInr: number;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly tableOfContents: readonly string[];
  readonly sampleExcerpt: readonly string[];
  readonly protectedChapters: readonly EbookProtectedChapter[];
  readonly relatedCourseSlug: string;
  readonly isActive: boolean;
  readonly isFeatured: boolean;
  readonly partnerDocxTemplate: PartnerDocxTemplateMeta | null;
}

export interface AdminUpsertEbookPayload {
  readonly title: string;
  readonly subtitle: string;
  readonly author?: string;
  readonly category: EbookCategory;
  readonly coverTheme?: EbookCoverTheme;
  readonly coverImageUrl?: string | null;
  readonly edition?: string;
  readonly isbn?: string;
  readonly pages?: number;
  readonly language?: string;
  readonly mrpInr: number;
  readonly offerPriceInr: number;
  readonly summary: string;
  readonly sampleNote?: string;
  readonly highlights?: readonly string[];
  readonly tableOfContents?: readonly string[];
  readonly relatedCourseSlug?: string;
  readonly isActive?: boolean;
  readonly isFeatured?: boolean;
}

/**
 * Public storefront DTO — strictly excludes internal partner white-label
 * `.docx` templates and unauthenticated full chapter bodies.
 */
export interface PublicEbookDto {
  readonly id: string;
  readonly slug: string;
  readonly number: string;
  readonly title: string;
  readonly subtitle: string;
  readonly author: string;
  readonly category: EbookCategory;
  readonly coverTheme: EbookCoverTheme;
  readonly coverImageUrl: string | null;
  readonly edition: string;
  readonly isbn: string;
  readonly pages: number;
  readonly language: string;
  readonly mrpInr: number;
  readonly offerPriceInr: number;
  readonly savingsInr: number;
  readonly savingsPercent: number;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly tableOfContents: readonly string[];
  readonly sampleExcerpt: readonly string[];
  readonly relatedCourseSlug: string;
  readonly isActive: boolean;
  readonly isFeatured: boolean;
  readonly hasPartnerTemplateConfigured: boolean;
}

/**
 * Authorized Partner / Admin DTO — includes white-label `.docx` template metadata.
 */
export interface AuthorizedPartnerEbookDto extends PublicEbookDto {
  readonly partnerDocxTemplate: PartnerDocxTemplateMeta | null;
}

export interface EbookOrderItemDto {
  readonly bookId: string;
  readonly bookTitle: string;
  readonly quantity: number;
  readonly mrpInr: number;
  readonly offerPriceInr: number;
  readonly lineTotalInr: number;
}

export type EbookPaymentMethod = 'UPI_QR' | 'RAZORPAY_ONLINE';

export interface EbookOrderRecord {
  readonly id: string;
  readonly orderNumber: string;
  readonly createdAt: string;
  readonly buyerName: string;
  readonly buyerMobile: string;
  readonly buyerEmail: string;
  readonly paymentMethod: EbookPaymentMethod;
  readonly paymentReference: string;
  readonly couponCode: string | null;
  readonly totalMrpInr: number;
  readonly catalogueSavingsInr: number;
  readonly couponDiscountInr: number;
  readonly netPayableInr: number;
  readonly status: 'PAID_UNLOCKED';
  readonly items: readonly EbookOrderItemDto[];
}

export interface UnlockedEbookAccessDto {
  readonly bookId: string;
  readonly bookTitle: string;
  readonly orderNumber: string;
  readonly buyerName: string;
  readonly buyerMobile: string;
  readonly unlockedAt: string;
  readonly chapters: readonly EbookProtectedChapter[];
}

export const EBOOK_CATEGORIES: readonly ('All' | EbookCategory)[] = [
  'All',
  'TallyPrime & Taxation',
  'Office & Excel',
  'Computer & Digital',
  'Career, English & Management',
];

export const AUTHORIZED_PREVIEW_PARTNER_CODES: readonly string[] = [
  'EE-PTR-VNS-01',
  'EE-PTR-GKP-02',
  'EE-PTR-PRY-03',
  'EE-ADMIN-WL',
];

export interface CouponEvaluation {
  readonly valid: boolean;
  readonly normalizedCode: string | null;
  readonly discountInr: number;
  readonly message: string;
}

export function evaluateEbookCoupon(
  rawCode: string,
  subtotalOfferInr: number,
  totalQuantity: number
): CouponEvaluation {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return {
      valid: false,
      normalizedCode: null,
      discountInr: 0,
      message: '',
    };
  }
  if (subtotalOfferInr <= 0) {
    return {
      valid: false,
      normalizedCode: null,
      discountInr: 0,
      message: 'Add at least one e-book to apply a coupon.',
    };
  }
  if (code === 'EMPOWER10') {
    const discountInr = Math.round(subtotalOfferInr * 0.1);
    return {
      valid: true,
      normalizedCode: code,
      discountInr,
      message: `EMPOWER10 applied — extra 10% off (₹${discountInr.toLocaleString('en-IN')} saved).`,
    };
  }
  if (code === 'STUDENT50') {
    if (subtotalOfferInr < 299) {
      return {
        valid: false,
        normalizedCode: null,
        discountInr: 0,
        message: 'STUDENT50 requires a minimum bag subtotal of ₹299.',
      };
    }
    return {
      valid: true,
      normalizedCode: code,
      discountInr: 50,
      message: 'STUDENT50 applied — flat ₹50 student discount unlocked.',
    };
  }
  if (code === 'CAREER15') {
    if (totalQuantity < 2) {
      return {
        valid: false,
        normalizedCode: null,
        discountInr: 0,
        message: 'CAREER15 applies when ordering 2 or more e-books.',
      };
    }
    const discountInr = Math.round(subtotalOfferInr * 0.15);
    return {
      valid: true,
      normalizedCode: code,
      discountInr,
      message: `CAREER15 bundle discount applied — 15% off (₹${discountInr.toLocaleString('en-IN')} saved).`,
    };
  }
  return {
    valid: false,
    normalizedCode: null,
    discountInr: 0,
    message: 'Invalid coupon code. Try EMPOWER10, STUDENT50, or CAREER15.',
  };
}

export function validateEbookCoverImageUrl(rawUrl: string | null | undefined) {
  return validateCourseBannerImageUrl(rawUrl);
}

/**
 * Validates authorized partner white-label `.docx` template filenames.
 * Strictly blocks raw URLs, Google Drive links, and path traversal so raw files
 * are never exposed publicly.
 */
export function validatePartnerDocxTemplateFileName(rawName: string): {
  readonly valid: boolean;
  readonly normalizedName: string | null;
  readonly error?: string;
} {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { valid: false, normalizedName: null, error: 'Enter a valid .docx template file name.' };
  }
  if (/https?:\/\/|drive\.google\.com|docs\.google\.com|javascript:|data:/i.test(trimmed)) {
    return {
      valid: false,
      normalizedName: null,
      error:
        'Raw URLs and Google Drive links are blocked. Provide a controlled internal .docx template filename (e.g., TallyPrime_Ultimate_PartnerTemplate.docx).',
    };
  }
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('/')) {
    return {
      valid: false,
      normalizedName: null,
      error: 'Use a clean filename without folder paths or traversal characters.',
    };
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._ -]{2,110}\.docx$/i.test(trimmed)) {
    return {
      valid: false,
      normalizedName: null,
      error: 'White-label template must be a valid .docx document filename.',
    };
  }
  return { valid: true, normalizedName: trimmed };
}

function buildDefaultChapters(
  title: string,
  category: EbookCategory,
  toc: readonly string[]
): readonly EbookProtectedChapter[] {
  return toc.slice(0, 4).map((heading, idx) => ({
    chapterNumber: idx + 1,
    title: heading,
    summary: `Structured practical walkthrough for ${heading} from ${title} by Ashish Verma.`,
    paragraphs: [
      `This protected chapter of "${title}" translates real classroom instruction at Empower Educare (Varanasi, Since 2003) into clear, step-by-step execution standards for ${category.toLowerCase()} learners and working professionals.`,
      `Begin by reviewing the core objective of ${heading}, checking prerequisite definitions, and verifying each step against realistic Indian business and workplace scenarios so you can reproduce accurate results without guesswork.`,
      `Practice Exercise: Reproduce the worked illustration from this section on your system, verify output totals or checkpoints carefully, and note common mistakes to avoid during live assessments and office audits.`,
    ],
    keyTakeaway: `Mastery of "${heading}" builds reliable, job-ready accuracy across exams and workplace tasks.`,
  }));
}

interface RawBookSeed {
  readonly number: string;
  readonly slug: string;
  readonly title: string;
  readonly subtitle: string;
  readonly category: EbookCategory;
  readonly coverTheme: EbookCoverTheme;
  readonly edition: string;
  readonly isbn: string;
  readonly pages: number;
  readonly mrpInr: number;
  readonly offerPriceInr: number;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly tableOfContents: readonly string[];
  readonly sampleExcerpt: readonly string[];
  readonly relatedCourseSlug: string;
  readonly defaultPartnerTemplate?: string;
}

const RAW_BOOK_SEEDS: readonly RawBookSeed[] = [
  {
    number: '01',
    slug: 'tallyprime-ultimate-vol-1-2',
    title: 'TallyPrime Ultimate Vol 1 & 2',
    subtitle: 'Complete Two-Volume Computerized Accounting, Inventory & GST Master Reference',
    category: 'TallyPrime & Taxation',
    coverTheme: 'tally_taxation',
    edition: '2026 Revised Edition',
    isbn: '978-93-89104-01-7',
    pages: 540,
    mrpInr: 699,
    offerPriceInr: 449,
    summary:
      'Flagship two-volume reference covering company creation, chart of accounts, advanced inventory, GST invoicing, GSTR-2B reconciliation, TDS/TCS, payroll, and year-end Balance Sheet finalization.',
    highlights: [
      'Volume 1: Core accounting vouchers, banking, inventory & cost centers',
      'Volume 2: GST returns, TDS compliance, payroll & financial finalization',
      '200+ solved real-business voucher illustrations from Varanasi & UP enterprises',
    ],
    tableOfContents: [
      'Company Architecture, Ledger Groups & Chart of Accounts',
      'Voucher Workflows, Banking Reconciliation & Inventory Valuation',
      'GST Configuration, E-Invoicing, E-Way Bill & GSTR-2B Matching',
      'TDS Compliance, Payroll Processing & Final Accounts Audit',
    ],
    sampleExcerpt: [
      'Accounting accuracy begins before the first voucher is entered. When a company is created in TallyPrime, structuring primary and secondary ledger groups properly determines whether your Trial Balance, Profit & Loss Account, and Balance Sheet remain audit-ready throughout the financial year.',
      'In Volume 1, we walk through a live trading and service enterprise case study—starting from opening balances, GSTIN activation, HSN/SAC mapping, and day-one sales/purchase entries.',
    ],
    relatedCourseSlug: 'cae',
    defaultPartnerTemplate: 'TallyPrime_Ultimate_Vol1_2_WhiteLabel.docx',
  },
  {
    number: '02',
    slug: 'tallyprime-basic-pro',
    title: 'TallyPrime Basic Pro',
    subtitle: 'Beginner-to-Professional Computerized Accounting & MIS Workbook',
    category: 'TallyPrime & Taxation',
    coverTheme: 'tally_taxation',
    edition: '2026 Edition',
    isbn: '978-93-89104-02-4',
    pages: 268,
    mrpInr: 399,
    offerPriceInr: 249,
    summary:
      'Structured foundation manual designed for commerce and non-commerce learners moving cleanly from accounting fundamentals to daily TallyPrime voucher execution and MIS reports.',
    highlights: [
      'Golden Rules of Accounting mapped directly to TallyPrime voucher keys',
      'Step-by-step practice sets for cashbook, bank book & party outstanding',
      'Keyboard shortcuts and speed-accuracy drills for office readiness',
    ],
    tableOfContents: [
      'Accounting Fundamentals & Double-Entry Principles',
      'TallyPrime Interface, Company Creation & Ledger Setup',
      'Day-to-Day Vouchers: Receipt, Payment, Contra, Sales & Purchase',
      'Trial Balance, Receivables/Payables & Essential MIS Reports',
    ],
    sampleExcerpt: [
      'Many first-time learners memorize shortcut keys without understanding why a transaction hits a Debit or Credit column. TallyPrime Basic Pro pairs every voucher screen with the underlying accounting logic so your books always tally cleanly.',
    ],
    relatedCourseSlug: 'tally-prime-gst',
    defaultPartnerTemplate: 'TallyPrime_Basic_Pro_WhiteLabel.docx',
  },
  {
    number: '03',
    slug: 'taxation-expert-with-tallyprime',
    title: 'Taxation Expert with TallyPrime',
    subtitle: 'Practical Indian GST Returns, TDS, TCS & Statutory Compliance Manual',
    category: 'TallyPrime & Taxation',
    coverTheme: 'tally_taxation',
    edition: '2026 GST & TDS Edition',
    isbn: '978-93-89104-03-1',
    pages: 342,
    mrpInr: 549,
    offerPriceInr: 349,
    summary:
      'End-to-end compliance guide on CGST/SGST/IGST treatment, Input Tax Credit eligibility, Reverse Charge Mechanism, GSTR-1/3B workflows, TDS deductions, and statutory challan reconciliation.',
    highlights: [
      'Complete GST rate setup, HSN summary & GSTR-2B ITC matching workflow',
      'TDS section-wise deduction tables (194C, 194J, 194I, 194H) in TallyPrime',
      'Real return error-resolution checklists used by practicing accountants',
    ],
    tableOfContents: [
      'GST Architecture, Composition vs Regular & Tax Ledger Setup',
      'RCM, Exempt Supplies, Credit/Debit Notes & E-Way Bill Rules',
      'GSTR-1, GSTR-2B Reconciliation & GSTR-3B Liability Set-Off',
      'TDS & TCS Practical Deductions, Challans & Statutory Reports',
    ],
    sampleExcerpt: [
      'Accurate taxation is not about filing returns at the last minute—it is about classifying every invoice correctly at the point of entry. Properly configured GST ledgers prevent ITC mismatches and penalty notices before they occur.',
    ],
    relatedCourseSlug: 'gst-taxation',
    defaultPartnerTemplate: 'Taxation_Expert_TallyPrime_WhiteLabel.docx',
  },
  {
    number: '04',
    slug: 'tallyprime-essential',
    title: 'TallyPrime Essential',
    subtitle: 'Concise Classroom Workbook for Daily Business Accounting',
    category: 'TallyPrime & Taxation',
    coverTheme: 'tally_taxation',
    edition: '2026 Edition',
    isbn: '978-93-89104-04-8',
    pages: 210,
    mrpInr: 349,
    offerPriceInr: 199,
    summary:
      'Focused practical workbook crafted for quick mastery of essential TallyPrime billing, stock tracking, bank reconciliation, and clean daybook reporting.',
    highlights: [
      'Crisp 30-day lab exercise plan for self-study and classroom batches',
      'Practical billing, discount columns & batch-wise stock management',
      'Chapter-end self-assessment quizzes with answer verification',
    ],
    tableOfContents: [
      'Quick-Start TallyPrime Workspace & Company Configuration',
      'Essential Billing, Stock Units & Godown Tracking',
      'Cash/Bank Reconciliation & Outstanding Follow-Up',
      'Monthly Business Summary & Practical Revision Sets',
    ],
    sampleExcerpt: [
      'TallyPrime Essential distills decades of classroom questions into clear, repeatable lab sheets so learners build immediate confidence on real billing counters and office desks.',
    ],
    relatedCourseSlug: 'tally-prime-gst',
  },
  {
    number: '05',
    slug: 'personality-development',
    title: 'Personality Development',
    subtitle: 'Executive Confidence, Communication Etiquette & Workplace Readiness',
    category: 'Career, English & Management',
    coverTheme: 'career_management',
    edition: '2026 Edition',
    isbn: '978-93-89104-05-5',
    pages: 196,
    mrpInr: 299,
    offerPriceInr: 179,
    summary:
      'Actionable handbook on self-awareness, professional body language, confident public speaking, office etiquette, emotional discipline, and personal interview presentation.',
    highlights: [
      'Practical self-audit worksheets for posture, voice & first impressions',
      'Group discussion and HR interview confidence frameworks',
      'Habit-building routines tailored for students and young professionals',
    ],
    tableOfContents: [
      'Self-Image, Mindset & Personal Values Foundation',
      'Non-Verbal Presence, Grooming & Professional Etiquette',
      'Assertive Communication, Listening & Stage Confidence',
      'Interview Readiness, Teamwork & Workplace Professionalism',
    ],
    sampleExcerpt: [
      'Personality is not an inherited gift reserved for a few—it is the visible sum of your daily preparation, clarity of thought, and respect for the people you interact with.',
    ],
    relatedCourseSlug: 'career-yatra',
  },
  {
    number: '06',
    slug: 'sales-management',
    title: 'Sales Management',
    subtitle: 'Consultative Selling, Territory Execution & Customer Retention',
    category: 'Career, English & Management',
    coverTheme: 'career_management',
    edition: '2026 Edition',
    isbn: '978-93-89104-06-2',
    pages: 224,
    mrpInr: 349,
    offerPriceInr: 219,
    summary:
      'Field-tested guide covering prospecting, needs discovery, ethical persuasion, objection handling, sales pipeline tracking, and team target leadership.',
    highlights: [
      'Real B2B and retail sales conversation scripts & objection playbooks',
      'Pipeline forecasting, KPI scorecards & conversion discipline',
      'Customer lifetime retention and referral-driven growth systems',
    ],
    tableOfContents: [
      'Modern Consultative Selling vs Push Selling',
      'Prospecting, Discovery Questions & Value Presentation',
      'Handling Price Objections, Negotiation & Closing',
      'Sales Team KPIs, CRM Discipline & Account Retention',
    ],
    sampleExcerpt: [
      'Great sales professionals do not pressure buyers into a decision; they diagnose the buyer’s real bottleneck with clarity and present a solution whose value speaks for itself.',
    ],
    relatedCourseSlug: 'digital-marketing',
  },
  {
    number: '07',
    slug: 'basics-of-computer',
    title: 'Basics of Computer',
    subtitle: 'Foundational Guide to Hardware, Operating Systems & Digital Literacy',
    category: 'Computer & Digital',
    coverTheme: 'computer_digital',
    edition: '2026 Edition',
    isbn: '978-93-89104-07-9',
    pages: 218,
    mrpInr: 299,
    offerPriceInr: 169,
    summary:
      'Clear, jargon-free primer on computer hardware, Windows file management, typing productivity, internet safety, email etiquette, and everyday digital applications.',
    highlights: [
      'Illustrated diagrams of CPU, memory hierarchy, input/output & storage',
      'Hands-on Windows desktop, shortcuts & folder organization exercises',
      'Cyber hygiene, strong passwords & safe digital payments guide',
    ],
    tableOfContents: [
      'Computer Architecture, Hardware & Peripheral Devices',
      'Operating System Essentials & File Management',
      'Essential Office Applications & Hindi/English Typing Basics',
      'Internet Browsing, Email Workflows & Cyber Safety',
    ],
    sampleExcerpt: [
      'Every advanced software skill—whether accounting, data analytics, or web publishing—rests on comfortable, disciplined control of your operating system, files, and keyboard shortcuts.',
    ],
    relatedCourseSlug: 'dca',
  },
  {
    number: '08',
    slug: 'course-on-computer-concepts',
    title: 'Course on Computer Concepts',
    subtitle: 'Structured NIELIT CCC Syllabus Manual with Practice MCQs',
    category: 'Computer & Digital',
    coverTheme: 'computer_digital',
    edition: '2026 NIELIT Aligned',
    isbn: '978-93-89104-08-6',
    pages: 292,
    mrpInr: 349,
    offerPriceInr: 199,
    summary:
      'Complete exam-oriented CCC manual covering LibreOffice Writer/Calc/Impress, digital financial tools (UPI, AEPS, NEFT/RTGS), e-governance portals, and 300+ chapter MCQs.',
    highlights: [
      'Aligned chapter-by-chapter with official NIELIT CCC syllabus modules',
      'LibreOffice & MS Office comparative shortcut reference tables',
      'Digital financial services, DigiLocker, UMANG & cyber security chapters',
    ],
    tableOfContents: [
      'Introduction to Computers & Operating Systems',
      'Word Processing (Writer / Word) & Spreadsheet (Calc / Excel)',
      'Presentations, Networking, Email & Social Media Governance',
      'Digital Financial Tools, FutureSkills & CCC Model Tests',
    ],
    sampleExcerpt: [
      'Designed specifically for competitive exam aspirants and government job applicants, this CCC handbook pairs conceptual clarity with the exact menu paths and shortcut questions tested in online exams.',
    ],
    relatedCourseSlug: 'ccc',
    defaultPartnerTemplate: 'NIELIT_CCC_Manual_WhiteLabel.docx',
  },
  {
    number: '09',
    slug: 'digital-marketing-navigator',
    title: 'Digital Marketing Navigator',
    subtitle: 'Practical Blueprint for SEO, Local Growth, Social Media & Performance Ads',
    category: 'Computer & Digital',
    coverTheme: 'computer_digital',
    edition: '2026 AI & Growth Edition',
    isbn: '978-93-89104-09-3',
    pages: 316,
    mrpInr: 499,
    offerPriceInr: 299,
    summary:
      'Hands-on digital growth manual drawing directly from Advertify.in campaigns—covering SEO architecture, Google Business Profile, Meta/Google Ads funnels, content calendars, and analytics.',
    highlights: [
      'Real local-business SEO and Google Maps ranking checklists',
      'Performance ad budgeting, landing page conversion & ROAS tracking',
      'AI-assisted content workflows without losing authentic brand voice',
    ],
    tableOfContents: [
      'Digital Brand Positioning & Customer Journey Mapping',
      'Search Engine Optimization (On-Page, Technical & Local SEO)',
      'Social Media Strategy, Reels Framework & Paid Ad Funnels',
      'Google Analytics, Conversion Metrics & Client Reporting',
    ],
    sampleExcerpt: [
      'Traffic without intent is vanity. Digital Marketing Navigator teaches you how to match search intent, crisp landing-page offers, and measurable conversion tracking so every marketing rupee stays accountable.',
    ],
    relatedCourseSlug: 'digital-marketing',
  },
  {
    number: '10',
    slug: 'digital-detox',
    title: 'Digital Detox',
    subtitle: 'Reclaiming Deep Focus, Study Discipline & Mental Clarity in a Noisy World',
    category: 'Career, English & Management',
    coverTheme: 'career_management',
    edition: '2026 Edition',
    isbn: '978-93-89104-10-9',
    pages: 176,
    mrpInr: 299,
    offerPriceInr: 179,
    summary:
      'Practical mindfulness and digital-habit playbook helping students, exam aspirants, and professionals overcome infinite scrolling, notification fatigue, and fragmented attention.',
    highlights: [
      '7-day and 21-day practical screen-time reset protocols',
      'Deep-work study blocks designed for students preparing for exams',
      'Turning smartphones back into intentional productivity tools',
    ],
    tableOfContents: [
      'The Attention Economy & Hidden Cost of Constant Notifications',
      'Auditing Your Daily Screen Triggers & Dopamine Loops',
      'The 21-Day Digital Detox & Deep Study Environment Blueprint',
      'Sustaining Calm Focus, Sleep Hygiene & Meaningful Offline Habits',
    ],
    sampleExcerpt: [
      'Technology should amplify your ambitions, not fracture your concentration into thirty-second fragments. Digital Detox gives you realistic boundaries that work even when your study and career require daily screen use.',
    ],
    relatedCourseSlug: 'career-yatra',
  },
  {
    number: '11',
    slug: 'career-counselor',
    title: 'Career Counselor',
    subtitle: 'Structured Decision Framework for Students, Parents & Skill Mentors',
    category: 'Career, English & Management',
    coverTheme: 'career_management',
    edition: '2026 Edition',
    isbn: '978-93-89104-11-6',
    pages: 232,
    mrpInr: 349,
    offerPriceInr: 199,
    summary:
      'Evidence-based guide to mapping aptitude, academic stream choices, vocational certifications, and long-term employability across commerce, IT, finance, and entrepreneurship.',
    highlights: [
      'Self-assessment matrices for Class 10, Class 12 & graduate learners',
      'Side-by-side comparison of accounting, IT, digital & government career tracks',
      'Parent-student conversation guides to avoid herd-mentality decisions',
    ],
    tableOfContents: [
      'Understanding Aptitude, Interest & Market Demand Alignment',
      'Post-12th & Graduation Skill Pathways Across Commerce & IT',
      'Evaluating Courses, Internships & Practical Skill Portfolios',
      'Building a 3-Year Career Action Roadmap',
    ],
    sampleExcerpt: [
      'A wrong career choice rarely stems from lack of talent—it usually happens when students pick degrees without seeing the day-to-day work behind them. This handbook brings structured clarity to every milestone decision.',
    ],
    relatedCourseSlug: 'career-yatra',
  },
  {
    number: '12',
    slug: 'career-yatra',
    title: 'Career Yatra',
    subtitle: 'From College Classroom to Confident Corporate & Entrepreneurial Growth',
    category: 'Career, English & Management',
    coverTheme: 'career_management',
    edition: '2026 Signature Edition',
    isbn: '978-93-89104-12-3',
    pages: 256,
    mrpInr: 399,
    offerPriceInr: 249,
    summary:
      'Companion book to Empower Educare’s flagship Career Yatra program—guiding learners through ATS resumes, portfolio building, mock interviews, workplace ethics, and continuous upskilling.',
    highlights: [
      'ATS-friendly resume templates & LinkedIn profile optimization checklists',
      '50+ structured HR and technical interview questions with answer frameworks',
      'First 90 days on the job: workplace reliability and growth habits',
    ],
    tableOfContents: [
      'Designing Your Career Vision & Employability Audit',
      'Crafting ATS-Ready Resumes, Cover Notes & Skill Portfolios',
      'Mastering Interviews, Salary Discussions & Employer Follow-Ups',
      'Workplace Excellence, Leadership & Lifelong Learning',
    ],
    sampleExcerpt: [
      'Career Yatra is built on one core truth observed across thousands of mentored learners in Varanasi since 2003: degrees open doors, but practical skill proof and disciplined execution build lasting careers.',
    ],
    relatedCourseSlug: 'career-yatra',
  },
  {
    number: '13',
    slug: 'spoken-english-essential-vol-1-2',
    title: 'Spoken English Essential Vol 1 & 2',
    subtitle: 'Two-Volume Practical Communication, Grammar & Workplace Fluency Series',
    category: 'Career, English & Management',
    coverTheme: 'career_management',
    edition: '2026 Two-Volume Edition',
    isbn: '978-93-89104-13-0',
    pages: 384,
    mrpInr: 499,
    offerPriceInr: 299,
    summary:
      'Progressive two-volume spoken English series moving learners from everyday sentence patterns and tense clarity to fluent office conversations, email writing, and interview articulation.',
    highlights: [
      'Volume 1: Functional tenses, everyday dialogues & pronunciation drills',
      'Volume 2: Corporate meetings, email writing & interview fluency',
      'Bilingual-friendly explanations designed for Indian learners',
    ],
    tableOfContents: [
      'Sentence Structure, Core Tenses & Everyday Conversational Patterns',
      'Vocabulary Building, Pronunciation & Hesitation Removal',
      'Workplace Dialogues, Telephone Etiquette & Client Calls',
      'Presentation Fluency, Email Drafting & Interview Expression',
    ],
    sampleExcerpt: [
      'Fluency improves when you stop translating word-by-word in your head and start thinking in practical, high-frequency sentence frames. Both volumes include daily 15-minute spoken drills.',
    ],
    relatedCourseSlug: 'spoken-english',
  },
  {
    number: '14',
    slug: 'hr-management',
    title: 'HR Management',
    subtitle: 'Applied Recruitment, Payroll Compliance, Attendance & People Operations',
    category: 'Career, English & Management',
    coverTheme: 'career_management',
    edition: '2026 Edition',
    isbn: '978-93-89104-14-7',
    pages: 274,
    mrpInr: 399,
    offerPriceInr: 249,
    summary:
      'Practical handbook on end-to-end human resource operations—job descriptions, candidate screening, onboarding documentation, PF/ESIC payroll compliance, and performance appraisals.',
    highlights: [
      'Ready-to-use HR letters, onboarding checklists & appraisal rubrics',
      'Indian payroll statutory overview: PF, ESIC, Professional Tax & leave rules',
      'Employee engagement and fair workplace policy frameworks',
    ],
    tableOfContents: [
      'Modern HR Role, Manpower Planning & Job Analysis',
      'Recruitment Sourcing, Interview Evaluation & Onboarding',
      'Attendance, Salary Structuring & PF/ESIC Statutory Basics',
      'Performance Reviews, Training & Retention Systems',
    ],
    sampleExcerpt: [
      'Effective HR balances institutional clarity with human empathy—ensuring fair recruitment, error-free payroll, and transparent growth expectations for every team member.',
    ],
    relatedCourseSlug: 'hr-payroll',
  },
  {
    number: '15',
    slug: 'excel-expert',
    title: 'Excel Expert',
    subtitle: 'Formulas, PivotTables, Power Query & Executive MIS Dashboard Mastery',
    category: 'Office & Excel',
    coverTheme: 'excel_office',
    edition: '2026 MIS Edition',
    isbn: '978-93-89104-15-4',
    pages: 328,
    mrpInr: 449,
    offerPriceInr: 279,
    summary:
      'Hands-on spreadsheet engineering manual covering XLOOKUP, INDEX-MATCH, logical & date formulas, data cleaning, PivotTables, Power Query automation, and interactive KPI dashboards.',
    highlights: [
      '120+ practical office formulas explained with business datasets',
      'MIS dashboard design rules for sales, accounts & inventory reporting',
      'Keyboard speed workflows and error-auditing techniques',
    ],
    tableOfContents: [
      'Cell Referencing, Structured Tables & Essential Functions',
      'Lookup & Dynamic Array Mastery (VLOOKUP, XLOOKUP, INDEX-MATCH)',
      'Data Validation, Conditional Formatting & PivotTable Analytics',
      'Power Query Automation & Executive MIS Dashboard Design',
    ],
    sampleExcerpt: [
      'In modern offices, knowing how to enter numbers into a spreadsheet is only the starting line. Excel Expert equips you to transform messy raw exports into automated, decision-ready dashboards in minutes.',
    ],
    relatedCourseSlug: 'advance-excel',
    defaultPartnerTemplate: 'Excel_Expert_MIS_WhiteLabel.docx',
  },
  {
    number: '16',
    slug: 'ms-office-expert',
    title: 'MS Office Expert',
    subtitle: 'Complete Office Automation Across Word, Excel & PowerPoint',
    category: 'Office & Excel',
    coverTheme: 'excel_office',
    edition: '2026 Complete Suite',
    isbn: '978-93-89104-16-1',
    pages: 312,
    mrpInr: 449,
    offerPriceInr: 269,
    summary:
      'All-in-one office productivity manual guiding learners through professional MS Word business documents, mail merge, Excel reporting, and executive PowerPoint presentation design.',
    highlights: [
      'MS Word: Official letters, multi-page reports, styles & mail merge',
      'MS Excel: Core formulas, charts, sorting, filtering & print layout',
      'MS PowerPoint: Clean slide hierarchy, visual storytelling & delivery',
    ],
    tableOfContents: [
      'MS Word Professional Formatting, Tables & Mail Merge Automation',
      'MS Excel Everyday Calculations, Charts & Print-Ready Reports',
      'MS PowerPoint Executive Slide Design & Visual Storytelling',
      'Integrated Office Workflows, PDF Publishing & Productivity Drills',
    ],
    sampleExcerpt: [
      'Clean documentation, accurate spreadsheets, and structured presentations form the daily backbone of every administrative, accounting, and corporate role.',
    ],
    relatedCourseSlug: 'ms-office',
  },
];

const FEATURED_SEED_NUMBERS = new Set(['01', '03', '12', '15']);

export function createSeededEbooks(): InternalEbookRecord[] {
  return RAW_BOOK_SEEDS.map((seed) => ({
    id: `ebook-${seed.number}`,
    slug: seed.slug,
    number: seed.number,
    title: seed.title,
    subtitle: seed.subtitle,
    author: 'Ashish Verma',
    category: seed.category,
    coverTheme: seed.coverTheme,
    coverImageUrl: null,
    edition: seed.edition,
    isbn: seed.isbn,
    pages: seed.pages,
    language: 'English (Easy Indian Context)',
    mrpInr: seed.mrpInr,
    offerPriceInr: seed.offerPriceInr,
    summary: seed.summary,
    highlights: seed.highlights,
    tableOfContents: seed.tableOfContents,
    sampleExcerpt: seed.sampleExcerpt,
    protectedChapters: buildDefaultChapters(
      seed.title,
      seed.category,
      seed.tableOfContents
    ),
    relatedCourseSlug: seed.relatedCourseSlug,
    isActive: true,
    isFeatured: FEATURED_SEED_NUMBERS.has(seed.number),
    partnerDocxTemplate: seed.defaultPartnerTemplate
      ? {
          fileName: seed.defaultPartnerTemplate,
          updatedAt: '2026-01-15T10:00:00.000Z',
          updatedByPartnerCode: 'EE-ADMIN-WL',
          notes: 'Official Empower Educare white-label institute template (.docx).',
        }
      : null,
  }));
}

export function buildEbookProtectedChapters(
  title: string,
  category: EbookCategory,
  toc: readonly string[]
): readonly EbookProtectedChapter[] {
  return buildDefaultChapters(title, category, toc);
}

export function toPublicEbookDto(book: InternalEbookRecord): PublicEbookDto {
  const savingsInr = Math.max(0, book.mrpInr - book.offerPriceInr);
  const savingsPercent =
    book.mrpInr > 0 ? Math.round((savingsInr / book.mrpInr) * 100) : 0;
  return {
    id: book.id,
    slug: book.slug,
    number: book.number,
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    category: book.category,
    coverTheme: book.coverTheme,
    coverImageUrl: book.coverImageUrl,
    edition: book.edition,
    isbn: book.isbn,
    pages: book.pages,
    language: book.language,
    mrpInr: book.mrpInr,
    offerPriceInr: book.offerPriceInr,
    savingsInr,
    savingsPercent,
    summary: book.summary,
    highlights: book.highlights,
    tableOfContents: book.tableOfContents,
    sampleExcerpt: book.sampleExcerpt,
    relatedCourseSlug: book.relatedCourseSlug,
    isActive: book.isActive ?? true,
    isFeatured: book.isFeatured ?? false,
    hasPartnerTemplateConfigured: book.partnerDocxTemplate !== null,
  };
}

export function toAuthorizedPartnerEbookDto(
  book: InternalEbookRecord
): AuthorizedPartnerEbookDto {
  return {
    ...toPublicEbookDto(book),
    partnerDocxTemplate: book.partnerDocxTemplate,
  };
}
